"""Preserve source-bound safety voids for severe replacement checklists."""

from importlib import import_module

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

LOCK_TIMEOUT_SQL = "DO $$ BEGIN SET LOCAL lock_timeout = '2s'; END $$;\n"

PREVIOUS = import_module("reviews.migrations.0003_append_only_reviews")
PREVIOUS_SQL = PREVIOUS.FORWARD_SQL.split("CREATE TRIGGER reviews_reviewsafetydisposition_guard")[
    0
].replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION", 1)
CHANGE_TYPES = "AND e.type IN ('shift.open', 'shift.motorcycle_change')"
USE_CHECK = """AND NOT EXISTS (SELECT 1 FROM shifts_shiftmotorcycleuse u
            WHERE u.started_event_id=e.id OR u.ended_event_id=e.id)
        AND NOT EXISTS (SELECT 1 FROM shifts_motorcycleblockevent b WHERE b.field_event_id=e.id)"""
FORWARD_SQL = PREVIOUS_SQL.replace("AND e.type='shift.open'", CHANGE_TYPES).replace(
    "AND NOT EXISTS (SELECT 1 FROM shifts_motorcycleblockevent b WHERE b.field_event_id=e.id)",
    USE_CHECK,
)


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    if (
        apps.get_model("reviews", "ReviewSafetyDisposition")
        .objects.filter(source_event__type="shift.motorcycle_change")
        .exists()
    ):
        raise IrreversibleError("Retain source-bound motorcycle change safety dispositions.")


class Migration(migrations.Migration):
    dependencies = [
        ("reviews", "0005_supply_source_dependency"),
        ("shifts", "0006_shift_motorcycle_use"),
    ]
    operations = [
        migrations.RunSQL(LOCK_TIMEOUT_SQL + FORWARD_SQL, LOCK_TIMEOUT_SQL + PREVIOUS_SQL),
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
