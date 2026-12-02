"""#441: the release schedule guard accepts a release point (or a legacy sampling point).

Only the trigger function body changes (`CREATE OR REPLACE`, no table lock, no row rewrite).
Either place must belong to the same organization and to the permit's quadrant.
"""

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

PREFIX = """
CREATE OR REPLACE FUNCTION releases_releaseschedule_validate() RETURNS trigger AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'release facts are insert-only'; END IF;
 IF NEW.created_by_id IS NULL OR NOT COALESCE((
"""

SUFFIX = """
 ),false)
 THEN RAISE EXCEPTION 'invalid release tenant or lineage'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
"""

NEW_CHECK = """EXISTS (
        SELECT 1 FROM scheduling_scheduledtask t
        JOIN releases_permitversion v ON v.id=NEW.permit_version_id
        JOIN releases_permit p ON p.id=v.permit_id
        LEFT JOIN geography_samplingpoint point ON point.id=t.point_id
        LEFT JOIN geography_block block ON block.id=point.block_id
        LEFT JOIN geography_releasepoint rp ON rp.id=t.release_point_id
        WHERE t.id=NEW.task_id AND t.organization_id=NEW.organization_id AND t.action='release'
          AND v.organization_id=NEW.organization_id AND p.organization_id=NEW.organization_id
          AND ((t.point_id IS NOT NULL AND point.organization_id=NEW.organization_id
                AND block.organization_id=NEW.organization_id AND p.quadrant_id=block.quadrant_id)
            OR (t.release_point_id IS NOT NULL AND rp.organization_id=NEW.organization_id
                AND p.quadrant_id=rp.quadrant_id)))"""

OLD_CHECK = """EXISTS (
        SELECT 1 FROM scheduling_scheduledtask t
        JOIN geography_samplingpoint point ON point.id=t.point_id
        JOIN geography_block block ON block.id=point.block_id
        JOIN releases_permitversion v ON v.id=NEW.permit_version_id
        JOIN releases_permit p ON p.id=v.permit_id
        WHERE t.id=NEW.task_id AND t.organization_id=NEW.organization_id AND t.action='release'
          AND point.organization_id=NEW.organization_id AND block.organization_id=NEW.organization_id
          AND v.organization_id=NEW.organization_id AND p.organization_id=NEW.organization_id
          AND p.quadrant_id=block.quadrant_id)"""


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    tasks = apps.get_model("scheduling", "ScheduledTask").objects.using(
        schema_editor.connection.alias
    )
    if tasks.filter(point__isnull=True).exists():
        raise IrreversibleError("Retain release tasks planned on release points.")


class Migration(migrations.Migration):
    dependencies = [
        ("geography", "0006_org_id_unique_targets"),
        ("releases", "0007_readable_codes"),
        ("scheduling", "0005_release_points"),
    ]

    operations = [
        migrations.RunSQL(PREFIX + NEW_CHECK + SUFFIX, PREFIX + OLD_CHECK + SUFFIX),
        # This dependency reverses before scheduling can protect its retained release tasks.
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
