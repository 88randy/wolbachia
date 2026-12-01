"""New receipt table: immutable authored facts; no alteration of domain owners."""

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

FORWARD_SQL = r"""
SET LOCAL lock_timeout = '2s';
CREATE FUNCTION reporting_label_insert_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Label receipts are insert-only' USING ERRCODE='23514';
END; $$;
CREATE TRIGGER reporting_labelprintreceipt_guard BEFORE UPDATE OR DELETE
ON reporting_labelprintreceipt FOR EACH ROW EXECUTE FUNCTION reporting_label_insert_only();
CREATE TRIGGER reporting_label_receipt_truncate BEFORE TRUNCATE
ON reporting_labelprintreceipt FOR EACH STATEMENT EXECUTE FUNCTION reporting_label_insert_only();
CREATE FUNCTION reporting_label_author_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM organizations_membership
    WHERE organization_id=NEW.organization_id AND user_id=NEW.created_by_id
  ) OR NEW.artifact_sha256 !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid label receipt author or digest' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER reporting_label_receipt_author BEFORE INSERT
ON reporting_labelprintreceipt FOR EACH ROW EXECUTE FUNCTION reporting_label_author_guard();
"""

REVERSE_SQL = """
SET LOCAL lock_timeout = '2s';
DROP TRIGGER reporting_label_receipt_author ON reporting_labelprintreceipt;
DROP FUNCTION reporting_label_author_guard();
DROP TRIGGER reporting_label_receipt_truncate ON reporting_labelprintreceipt;
DROP TRIGGER reporting_labelprintreceipt_guard ON reporting_labelprintreceipt;
DROP FUNCTION reporting_label_insert_only();
"""


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    if apps.get_model("reporting", "LabelPrintReceipt").objects.exists():
        raise IrreversibleError("Retain immutable label generation receipts.")


class Migration(migrations.Migration):
    dependencies = [("reporting", "0001_label_print_receipts")]
    operations = [
        migrations.RunSQL(FORWARD_SQL, REVERSE_SQL),
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
