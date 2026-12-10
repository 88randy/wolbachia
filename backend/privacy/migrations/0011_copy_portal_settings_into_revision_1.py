"""Portal configuration versions are insert-only; today's settings become revision 1 (#459).

Each existing `PortalSettings` row is copied, with the environment threshold and open-QA rule in
force at migration time and every period `all_time`, so the public output does not change. The
author is null (a migration, not a person). `PortalSettings` is kept, read-only, for history.
"""

from django.apps.registry import Apps
from django.conf import settings
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

# The table is new (no traffic), so these statements take no contended lock; the timeout is a guard.
# No TRUNCATE trigger: Django's transactional test flush truncates every table.
FORWARD_SQL = r"""
SET LOCAL lock_timeout = '2s';
CREATE FUNCTION privacy_portalconfigurationversion_insert_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Portal configuration versions are insert-only' USING ERRCODE='23514';
END; $$;
CREATE TRIGGER privacy_portalconfigurationversion_guard BEFORE UPDATE OR DELETE
ON privacy_portalconfigurationversion FOR EACH ROW
EXECUTE FUNCTION privacy_portalconfigurationversion_insert_only();
"""

REVERSE_SQL = """
SET LOCAL lock_timeout = '2s';
DROP TRIGGER privacy_portalconfigurationversion_guard ON privacy_portalconfigurationversion;
DROP FUNCTION privacy_portalconfigurationversion_insert_only();
"""


def copy_settings(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    alias = schema_editor.connection.alias
    legacy = apps.get_model("privacy", "PortalSettings").objects.using(alias)
    versions = apps.get_model("privacy", "PortalConfigurationVersion").objects.using(alias)
    versions.bulk_create(
        [
            versions.model(
                organization_id=row.organization_id,
                created_by=None,
                revision=1,
                enabled=row.enabled,
                indicators=list(row.indicators),
                suppression_mode="threshold",
                min_cell=settings.PORTAL_MIN_CELL,
                exclude_open_blind_counts=settings.PORTAL_EXCLUDE_OPEN_BLIND_COUNTS,
                totals_period="all_time",
                trends_weeks=None,
                coverage_period="all_time",
                downloads=[],
                show_everything_ack=False,
            )
            for row in legacy.order_by("organization_id")
            if not versions.filter(organization_id=row.organization_id).exists()
        ]
    )


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    versions = apps.get_model("privacy", "PortalConfigurationVersion")
    if versions.objects.using(schema_editor.connection.alias).exists():
        raise IrreversibleError("Retain portal configuration versions.")


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0010_accesslog_portal_receipts"),
        ("privacy", "0010_portal_configuration_versions"),
    ]

    operations = [
        migrations.RunSQL(FORWARD_SQL, REVERSE_SQL),
        migrations.RunPython(copy_settings, protect_reverse),
    ]
