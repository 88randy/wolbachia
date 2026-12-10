"""Insert-only subject visibility versions that name an item of their own organization (#460)."""

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

# The table is new (no traffic), so these statements take no contended lock; the timeout is a guard.
# No TRUNCATE trigger: Django's transactional test flush truncates every table.
FORWARD_SQL = r"""
SET LOCAL lock_timeout = '2s';
CREATE FUNCTION people_visibility_insert_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Subject visibility versions are insert-only' USING ERRCODE='23514';
END; $$;
CREATE TRIGGER people_visibility_guard BEFORE UPDATE OR DELETE
ON people_subjectvisibilityversion FOR EACH ROW EXECUTE FUNCTION people_visibility_insert_only();
CREATE FUNCTION people_visibility_item() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
    (NEW.item_kind = 'training' AND EXISTS (SELECT 1 FROM people_training
      WHERE id = NEW.item_id AND organization_id = NEW.organization_id))
    OR (NEW.item_kind = 'evaluation_rubric' AND EXISTS (SELECT 1 FROM people_evaluationrubric
      WHERE id = NEW.item_id AND organization_id = NEW.organization_id))
  ) OR (NEW.level = 'selected') <> (jsonb_array_length(NEW.parts) > 0) THEN
    RAISE EXCEPTION 'Invalid subject visibility item or parts' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER people_visibility_item BEFORE INSERT
ON people_subjectvisibilityversion FOR EACH ROW EXECUTE FUNCTION people_visibility_item();
"""

REVERSE_SQL = """
SET LOCAL lock_timeout = '2s';
DROP TRIGGER people_visibility_item ON people_subjectvisibilityversion;
DROP FUNCTION people_visibility_item();
DROP TRIGGER people_visibility_guard ON people_subjectvisibilityversion;
DROP FUNCTION people_visibility_insert_only();
"""


# The people command receipt guards of 0002 accept a closed operation list. Extend each live
# function body with exact, single-occurrence edits instead of re-copying 600 lines of PL/pgSQL.
RECEIPT_EDITS = (
    (
        "people_fact_guard",
        "'evaluation.create','evaluation.revise','evaluation.void','notice_policy.version')",
        "'evaluation.create','evaluation.revise','evaluation.void','notice_policy.version',"
        "'training.visibility','rubric.visibility')",
    ),
    (
        "people_complete_guard",
        "WHEN 'notice_policy.version' THEN 'people_evaluationnoticepolicyversion' END;",
        "WHEN 'notice_policy.version' THEN 'people_evaluationnoticepolicyversion'"
        " WHEN 'training.visibility' THEN 'people_subjectvisibilityversion'"
        " WHEN 'rubric.visibility' THEN 'people_subjectvisibilityversion' END;",
    ),
    (
        "people_complete_guard",
        "OR (NEW.operation='rubric.version' AND NEW.target_id IS DISTINCT FROM"
        " (target->>'rubric_id')::uuid)",
        "OR (NEW.operation='rubric.version' AND NEW.target_id IS DISTINCT FROM"
        " (target->>'rubric_id')::uuid)\n      OR (NEW.operation IN ('training.visibility',"
        "'rubric.visibility') AND NEW.target_id IS DISTINCT FROM (target->>'item_id')::uuid)",
    ),
    # Eligibility producer v2 publishes display-only labels outside the assessed facts.
    (
        "people_complete_guard",
        "ARRAY['id','organization_id','assessment_receipt','version']",
        "ARRAY['id','organization_id','assessment_receipt','version','center_code','quadrant_code']",
    ),
)


def _edit_receipt_guards(schema_editor: BaseDatabaseSchemaEditor, *, forward: bool) -> None:
    with schema_editor.connection.cursor() as cursor:
        for function, before, after in RECEIPT_EDITS:
            old, new = (before, after) if forward else (after, before)
            cursor.execute("SELECT pg_get_functiondef(%s::regproc)", [function])
            definition = cursor.fetchone()[0]
            if definition.count(old) != 1:
                raise IrreversibleError(f"Unexpected {function} body; edit it by hand.")
            cursor.execute(definition.replace(old, new))


def extend_receipt_guards(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    _edit_receipt_guards(schema_editor, forward=True)


def restore_receipt_guards(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    if apps.get_model("people", "SubjectVisibilityVersion").objects.exists():
        raise IrreversibleError("Retain immutable subject visibility versions.")
    _edit_receipt_guards(schema_editor, forward=False)


class Migration(migrations.Migration):
    dependencies = [("people", "0003_subject_visibility")]
    operations = [
        migrations.RunPython(extend_receipt_guards, restore_receipt_guards),
        migrations.RunSQL(FORWARD_SQL, REVERSE_SQL),
    ]
