"""Preserve source-bound safety voids for severe replacement checklists."""

from importlib import import_module

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

LOCK_TIMEOUT_SQL = "DO $$ BEGIN SET LOCAL lock_timeout = '2s'; END $$;\n"

PREVIOUS = import_module("reviews.migrations.0003_append_only_reviews")
SAFETY_FUNCTION = "CREATE FUNCTION reviews_reviewsafetydisposition_guard()"
SAFETY_TRIGGER = "CREATE TRIGGER reviews_reviewsafetydisposition_guard"
assert PREVIOUS.FORWARD_SQL.count(SAFETY_FUNCTION) == 1
assert PREVIOUS.FORWARD_SQL.count(SAFETY_TRIGGER) == 1
PREVIOUS_SQL = PREVIOUS.FORWARD_SQL.split(SAFETY_TRIGGER)[0].replace(
    SAFETY_FUNCTION, "CREATE OR REPLACE FUNCTION reviews_reviewsafetydisposition_guard()", 1
)
CHANGE_TYPES = "AND e.type IN ('shift.open', 'shift.motorcycle_change')"
OPEN_TYPE = "AND e.type='shift.open'"
BLOCK_CHECK = (
    "AND NOT EXISTS (SELECT 1 FROM shifts_motorcycleblockevent b WHERE b.field_event_id=e.id)"
)
USE_CHECK = """AND NOT EXISTS (SELECT 1 FROM shifts_shiftmotorcycleuse u
            WHERE u.started_event_id=e.id OR u.ended_event_id=e.id)
        AND NOT EXISTS (SELECT 1 FROM shifts_motorcycleblockevent b WHERE b.field_event_id=e.id)"""
assert PREVIOUS_SQL.count(OPEN_TYPE) == 1 and PREVIOUS_SQL.count(BLOCK_CHECK) == 1
FORWARD_SQL = PREVIOUS_SQL.replace(OPEN_TYPE, CHANGE_TYPES).replace(BLOCK_CHECK, USE_CHECK)

DEPENDENCIES = import_module("reviews.migrations.0005_supply_source_dependency")
SHIFT_PARENT = """(d.kind='shift' AND EXISTS (SELECT 1 FROM shifts_shift f
                WHERE f.id=d.declared_id AND f.opened_event_id=parent.id
                AND f.organization_id=NEW.organization_id AND f.courier_id=child.created_by_id))"""
CHANGE_PARENT = """(d.kind='shift' AND parent.type='shift.motorcycle_change'
                AND d.candidate_source_id=parent.id
                AND parent.shift_id=child.shift_id AND parent.shift_id=d.declared_id
                AND parent.device_time<child.device_time
                AND EXISTS (SELECT 1 FROM shifts_shiftmotorcycleuse u
                    WHERE u.started_event_id=parent.id AND u.shift_id=d.declared_id
                    AND u.organization_id=NEW.organization_id))"""
assert DEPENDENCIES.CONDITION.count(SHIFT_PARENT) == 1
DEPENDENCY_CONDITION = DEPENDENCIES.CONDITION.replace(
    SHIFT_PARENT, f"({SHIFT_PARENT} OR {CHANGE_PARENT})"
)


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    alias = schema_editor.connection.alias
    if (
        apps.get_model("reviews", "ReviewSafetyDisposition")
        .objects.using(alias)
        .filter(source_event__type="shift.motorcycle_change")
        .exists()
    ):
        raise IrreversibleError("Retain source-bound motorcycle change safety dispositions.")
    changes = (
        apps.get_model("field_sync", "FieldEvent")
        .objects.using(alias)
        .filter(type="shift.motorcycle_change")
    )
    if (
        apps.get_model("reviews", "ReviewDependency")
        .objects.using(alias)
        .filter(kind="shift", candidate_source_id__in=changes.values("pk"))
        .exists()
    ):
        raise IrreversibleError("Retain motorcycle change causal dependencies.")


class Migration(migrations.Migration):
    dependencies = [
        ("reviews", "0005_supply_source_dependency"),
        ("shifts", "0006_shift_motorcycle_use"),
    ]
    operations = [
        migrations.RunSQL(LOCK_TIMEOUT_SQL + FORWARD_SQL, LOCK_TIMEOUT_SQL + PREVIOUS_SQL),
        migrations.RunSQL(
            LOCK_TIMEOUT_SQL + DEPENDENCIES.PREVIOUS.guard_sql(DEPENDENCY_CONDITION),
            LOCK_TIMEOUT_SQL + DEPENDENCIES.PREVIOUS.guard_sql(DEPENDENCIES.CONDITION),
        ),
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
