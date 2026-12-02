"""Keep release-point versions within their exact point and organization (#441).

Concurrent unique indexes provide FK targets without scanning under a write lock.
Metadata locks are bounded to two seconds; validation runs in separate statements.
No historical row is rewritten. Pause scheduling writers before a schema downgrade.
"""

from django.apps.registry import Apps
from django.db import migrations, models
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

INDEX_SQL = (
    "CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS geography_releasepoint_org_id_uniq"
    " ON geography_releasepoint (organization_id, id);",
    "CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS geography_releaseversion_org_point_id_uniq"
    " ON geography_releasepointversion (organization_id, point_id, id);",
)

GUARD_SQL = """
DO $$ BEGIN
  SET LOCAL lock_timeout = '2s';
  ALTER TABLE geography_releasepoint
    ADD CONSTRAINT geography_releasepoint_org_id_uniq
    UNIQUE USING INDEX geography_releasepoint_org_id_uniq;
  ALTER TABLE geography_releasepointversion
    ADD CONSTRAINT geography_releaseversion_org_point_id_uniq
    UNIQUE USING INDEX geography_releaseversion_org_point_id_uniq;
  ALTER TABLE geography_releasepointversion
    ADD CONSTRAINT geography_release_version_point_org_fk
    FOREIGN KEY (organization_id, point_id)
    REFERENCES geography_releasepoint (organization_id, id)
    DEFERRABLE INITIALLY DEFERRED NOT VALID;
  ALTER TABLE scheduling_scheduledtask
    ADD CONSTRAINT scheduling_task_release_version_lineage_fk
    FOREIGN KEY (organization_id, release_point_id, release_point_version_id)
    REFERENCES geography_releasepointversion (organization_id, point_id, id)
    DEFERRABLE INITIALLY DEFERRED NOT VALID;
END $$;
"""

REVERSE_SQL = """
DO $$ BEGIN
  SET LOCAL lock_timeout = '2s';
  ALTER TABLE scheduling_scheduledtask
    DROP CONSTRAINT scheduling_task_release_version_lineage_fk;
  ALTER TABLE geography_releasepointversion
    DROP CONSTRAINT geography_release_version_point_org_fk,
    DROP CONSTRAINT geography_releaseversion_org_point_id_uniq;
  ALTER TABLE geography_releasepoint
    DROP CONSTRAINT geography_releasepoint_org_id_uniq;
END $$;
"""


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    if (
        apps.get_model("scheduling", "ScheduledTask")
        .objects.using(schema_editor.connection.alias)
        .filter(release_point_id__isnull=False)
        .exists()
    ):
        raise IrreversibleError("Retain release tasks planned on release points.")


class Migration(migrations.Migration):
    atomic = False

    dependencies = [
        ("geography", "0006_org_id_unique_targets"),
        ("releases", "0008_release_schedule_release_point"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                # The adopted unique constraints own these indexes and drop them on reverse.
                migrations.RunSQL(INDEX_SQL, migrations.RunSQL.noop),
                migrations.RunSQL(GUARD_SQL, REVERSE_SQL),
                migrations.RunSQL(
                    "ALTER TABLE geography_releasepointversion"
                    " VALIDATE CONSTRAINT geography_release_version_point_org_fk;",
                    migrations.RunSQL.noop,
                ),
                migrations.RunSQL(
                    "ALTER TABLE scheduling_scheduledtask"
                    " VALIDATE CONSTRAINT scheduling_task_release_version_lineage_fk;",
                    migrations.RunSQL.noop,
                ),
            ],
            state_operations=[
                migrations.AddConstraint(
                    model_name="releasepoint",
                    constraint=models.UniqueConstraint(
                        fields=("organization", "id"),
                        name="geography_releasepoint_org_id_uniq",
                    ),
                ),
                migrations.AddConstraint(
                    model_name="releasepointversion",
                    constraint=models.UniqueConstraint(
                        fields=("organization", "point", "id"),
                        name="geography_releaseversion_org_point_id_uniq",
                    ),
                ),
            ],
        ),
        # First on reverse: refuse before removing guards or changing migration records.
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
