"""Insert-only revisions whose original and revised exports share the row's organization."""

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

# The table is new (no traffic), so these statements take no contended lock; the timeout is a guard.
# No TRUNCATE trigger: Django's transactional test flush truncates every table.
FORWARD_SQL = r"""
SET LOCAL lock_timeout = '2s';
CREATE FUNCTION privacy_reportrevision_insert_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Report revisions are insert-only' USING ERRCODE='23514';
END; $$;
CREATE TRIGGER privacy_reportrevision_guard BEFORE UPDATE OR DELETE
ON privacy_reportrevision FOR EACH ROW EXECUTE FUNCTION privacy_reportrevision_insert_only();
CREATE FUNCTION privacy_reportrevision_same_org() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM privacy_exportjob
      WHERE id IN (NEW.original_id, NEW.export_job_id)
        AND organization_id = NEW.organization_id) <> 2
     OR length(btrim(NEW.reason)) < 10 THEN
    RAISE EXCEPTION 'Invalid report revision organization or reason' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER privacy_reportrevision_org BEFORE INSERT
ON privacy_reportrevision FOR EACH ROW EXECUTE FUNCTION privacy_reportrevision_same_org();
"""

REVERSE_SQL = """
SET LOCAL lock_timeout = '2s';
DROP TRIGGER privacy_reportrevision_org ON privacy_reportrevision;
DROP FUNCTION privacy_reportrevision_same_org();
DROP TRIGGER privacy_reportrevision_guard ON privacy_reportrevision;
DROP FUNCTION privacy_reportrevision_insert_only();
"""


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    if apps.get_model("privacy", "ReportRevision").objects.exists():
        raise IrreversibleError("Retain immutable report revisions.")


class Migration(migrations.Migration):
    dependencies = [("privacy", "0008_report_revision")]
    operations = [
        migrations.RunSQL(FORWARD_SQL, REVERSE_SQL),
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
