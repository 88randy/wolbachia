"""Release tasks reference a release point (#441): additive, bounded locks, no row rewrite.

Existing tasks (including legacy release tasks on sampling points) are untouched: the new
columns are nullable, `point_id` merely drops NOT NULL, and the new CHECK still admits every
existing row. The scan-heavy steps run after the short exclusive DDL: CHECK/FK constraints are
added NOT VALID and validated afterwards, indexes are built CONCURRENTLY (hence non-atomic).
No BEGIN/COMMIT in raw SQL: DO blocks keep `SET LOCAL lock_timeout` statement-scoped.
"""

import django.db.models.deletion
from django.apps.registry import Apps
from django.conf import settings
from django.db import migrations, models
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

TABLE = "scheduling_scheduledtask"

CHECK = (
    "(action = 'release' AND point_id IS NULL AND release_point_id IS NOT NULL"
    " AND release_point_version_id IS NOT NULL)"
    " OR (action = 'release' AND point_id IS NOT NULL AND release_point_id IS NULL"
    " AND release_point_version_id IS NULL)"
    " OR (action IN ('place', 'check', 'remove') AND point_id IS NOT NULL AND release_point_id IS NULL"
    " AND release_point_version_id IS NULL)"
)

EXPAND_SQL = f"""
DO $$ BEGIN
  SET LOCAL lock_timeout = '2s';
  ALTER TABLE {TABLE}
    ADD COLUMN release_point_id uuid NULL,
    ADD COLUMN release_point_version_id uuid NULL,
    ALTER COLUMN point_id DROP NOT NULL;
  ALTER TABLE {TABLE} ADD CONSTRAINT scheduling_task_place CHECK ({CHECK}) NOT VALID;
  ALTER TABLE {TABLE} ADD CONSTRAINT scheduling_task_release_point_fk
    FOREIGN KEY (release_point_id) REFERENCES geography_releasepoint (id)
    DEFERRABLE INITIALLY DEFERRED NOT VALID;
  ALTER TABLE {TABLE} ADD CONSTRAINT scheduling_task_release_version_fk
    FOREIGN KEY (release_point_version_id) REFERENCES geography_releasepointversion (id)
    DEFERRABLE INITIALLY DEFERRED NOT VALID;
END $$;
"""

VALIDATE_SQL = (
    f"ALTER TABLE {TABLE} VALIDATE CONSTRAINT scheduling_task_place;",
    f"ALTER TABLE {TABLE} VALIDATE CONSTRAINT scheduling_task_release_point_fk;",
    f"ALTER TABLE {TABLE} VALIDATE CONSTRAINT scheduling_task_release_version_fk;",
)

INDEX_SQL = (
    "CREATE INDEX CONCURRENTLY IF NOT EXISTS scheduling_task_release_point_idx"
    f" ON {TABLE} (release_point_id);",
    "CREATE INDEX CONCURRENTLY IF NOT EXISTS scheduling_task_release_version_idx"
    f" ON {TABLE} (release_point_version_id);",
    "CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS scheduling_task_release_identity"
    f" ON {TABLE} (organization_id, release_point_id, due_date)"
    " WHERE release_point_id IS NOT NULL;",
)

REVERSE_SQL = f"""
DO $$ BEGIN
  SET LOCAL lock_timeout = '2s';
  DROP INDEX IF EXISTS scheduling_task_release_identity;
  DROP INDEX IF EXISTS scheduling_task_release_point_idx;
  DROP INDEX IF EXISTS scheduling_task_release_version_idx;
  ALTER TABLE {TABLE} DROP CONSTRAINT scheduling_task_place;
  ALTER TABLE {TABLE} DROP COLUMN release_point_id, DROP COLUMN release_point_version_id;
  ALTER TABLE {TABLE} ALTER COLUMN point_id SET NOT NULL;
END $$;
"""


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    tasks = apps.get_model("scheduling", "ScheduledTask").objects.using(
        schema_editor.connection.alias
    )
    if tasks.filter(point__isnull=True).exists():
        raise IrreversibleError("Retain release tasks planned on release points.")


class Migration(migrations.Migration):
    atomic = False

    dependencies = [
        ("geography", "0006_org_id_unique_targets"),
        ("organizations", "0009_org_id_unique_targets"),
        ("scheduling", "0004_remove_task_action"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunSQL(EXPAND_SQL, REVERSE_SQL),
                migrations.RunSQL(VALIDATE_SQL, migrations.RunSQL.noop),
                migrations.RunSQL(INDEX_SQL, migrations.RunSQL.noop),
            ],
            state_operations=[
                migrations.AddField(
                    model_name="scheduledtask",
                    name="release_point",
                    field=models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="scheduled_tasks",
                        to="geography.releasepoint",
                    ),
                ),
                migrations.AddField(
                    model_name="scheduledtask",
                    name="release_point_version",
                    field=models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="+",
                        to="geography.releasepointversion",
                    ),
                ),
                migrations.AlterField(
                    model_name="scheduledtask",
                    name="point",
                    field=models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="scheduled_tasks",
                        to="geography.samplingpoint",
                    ),
                ),
                migrations.AddConstraint(
                    model_name="scheduledtask",
                    constraint=models.UniqueConstraint(
                        condition=models.Q(("release_point__isnull", False)),
                        fields=("organization", "release_point", "due_date"),
                        name="scheduling_task_release_identity",
                    ),
                ),
                migrations.AddConstraint(
                    model_name="scheduledtask",
                    constraint=models.CheckConstraint(
                        condition=models.Q(
                            models.Q(
                                ("action", "release"),
                                ("point__isnull", True),
                                ("release_point__isnull", False),
                                ("release_point_version__isnull", False),
                            ),
                            models.Q(
                                ("action", "release"),
                                ("point__isnull", False),
                                ("release_point__isnull", True),
                                ("release_point_version__isnull", True),
                            ),
                            models.Q(
                                ("action__in", ["place", "check", "remove"]),
                                ("point__isnull", False),
                                ("release_point__isnull", True),
                                ("release_point_version__isnull", True),
                            ),
                            _connector="OR",
                        ),
                        name="scheduling_task_place",
                    ),
                ),
            ],
        ),
        # Reverse checks retained tasks before dropping their columns or indexes.
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
