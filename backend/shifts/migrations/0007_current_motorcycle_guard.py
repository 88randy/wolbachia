"""Allow only an audited open-use transition to move the current motorcycle pointer."""

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError
from django.db.models import OuterRef, Subquery

LOCK_TIMEOUT_SQL = "DO $$ BEGIN SET LOCAL lock_timeout = '2s'; END $$;\n"

FORWARD_SQL = """
CREATE OR REPLACE FUNCTION shifts_shift_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'shifts are never deleted';
    END IF;
    IF OLD.status <> 'open'
       OR (to_jsonb(NEW) - 'motorcycle_id' - 'status' - 'closed_at_device' - 'closed_event_id'
                         - 'odometer_close_km' - 'close_note')
          IS DISTINCT FROM (to_jsonb(OLD) - 'motorcycle_id' - 'status' - 'closed_at_device' - 'closed_event_id'
                         - 'odometer_close_km' - 'close_note') THEN
        RAISE EXCEPTION 'shift opening facts are insert-only';
    END IF;
    IF NEW.motorcycle_id IS DISTINCT FROM OLD.motorcycle_id AND (
        NEW.status <> 'open'
        OR (to_jsonb(NEW) - 'motorcycle_id') IS DISTINCT FROM (to_jsonb(OLD) - 'motorcycle_id')
        OR NOT EXISTS (
            SELECT 1 FROM shifts_shiftmotorcycleuse current_use
            JOIN shifts_shiftmotorcycleuse previous_use
              ON previous_use.shift_id = current_use.shift_id
             AND previous_use.sequence = current_use.sequence - 1
             AND previous_use.ended_event_id = current_use.started_event_id
             AND previous_use.ended_at_device = current_use.started_at_device
            WHERE current_use.shift_id = NEW.id
              AND current_use.organization_id = NEW.organization_id
              AND current_use.motorcycle_id = NEW.motorcycle_id
              AND current_use.ended_event_id IS NULL
              AND previous_use.motorcycle_id = OLD.motorcycle_id
        )
    ) THEN
        RAISE EXCEPTION 'current motorcycle requires an audited open-use transition';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
"""

REVERSE_SQL = """
CREATE OR REPLACE FUNCTION shifts_shift_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'shifts are never deleted';
    END IF;
    IF OLD.status <> 'open'
       OR (to_jsonb(NEW) - 'status' - 'closed_at_device' - 'closed_event_id'
                         - 'odometer_close_km' - 'close_note')
          IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'closed_at_device' - 'closed_event_id'
                         - 'odometer_close_km' - 'close_note') THEN
        RAISE EXCEPTION 'shifts are insert-only (only an open shift can be closed)';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
"""


def ensure_reversible(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    shift = apps.get_model("shifts", "Shift")
    uses = apps.get_model("shifts", "ShiftMotorcycleUse")
    alias = schema_editor.connection.alias
    first_motorcycle = uses.objects.using(alias).filter(shift_id=OuterRef("pk"), sequence=1)
    if (
        shift.objects.using(alias)
        .exclude(motorcycle_id=Subquery(first_motorcycle.values("motorcycle_id")[:1]))
        .exists()
    ):
        raise IrreversibleError(
            "Current motorcycle pointers require the motorcycle-change backend."
        )


class Migration(migrations.Migration):
    dependencies = [("shifts", "0006_shift_motorcycle_use")]
    operations = [
        migrations.RunSQL(LOCK_TIMEOUT_SQL + FORWARD_SQL, LOCK_TIMEOUT_SQL + REVERSE_SQL),
        migrations.RunPython(migrations.RunPython.noop, ensure_reversible),
    ]
