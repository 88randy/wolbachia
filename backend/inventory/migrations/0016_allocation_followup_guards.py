"""Validate the exact append-only write-off correction and its one inverse stock leg."""

from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError
from django.db.migrations.state import StateApps

GUARD = """
CREATE FUNCTION inventory_write_off_void_complete() RETURNS trigger AS $$
DECLARE audit inventory_writeoffvoid; execution inventory_inventoryintentexecution;
  operation inventory_stockoperation; loss inventory_lotwriteoff; intent inventory_inventoryintent;
BEGIN
  IF TG_TABLE_NAME='inventory_writeoffvoid' THEN audit=NEW;
  ELSIF TG_TABLE_NAME='inventory_stockoperation' THEN
    IF NEW.write_off_void_id IS NULL THEN RETURN NEW; END IF;
    SELECT * INTO audit FROM inventory_writeoffvoid WHERE id=NEW.write_off_void_id;
  ELSE
    SELECT * INTO operation FROM inventory_stockoperation WHERE id=NEW.operation_id;
    IF operation.write_off_void_id IS NULL THEN RETURN NEW; END IF;
    SELECT * INTO audit FROM inventory_writeoffvoid WHERE id=operation.write_off_void_id;
  END IF;
  SELECT * INTO execution FROM inventory_inventoryintentexecution WHERE id=audit.execution_id;
  SELECT * INTO intent FROM inventory_inventoryintent WHERE id=execution.intent_id;
  IF execution.organization_id IS DISTINCT FROM audit.organization_id
    OR intent.kind NOT IN ('lot_write_off','bag_disposal') OR audit.created_by_id IS NULL
    OR char_length(btrim(audit.reason)) NOT BETWEEN 10 AND 1000 OR btrim(audit.reason_code)=''
    OR audit.input_hash !~ '^[0-9a-f]{64}$'
    THEN RAISE EXCEPTION 'write-off void requires its genuine same-organization source and reason'; END IF;
  IF intent.kind='bag_disposal' THEN
    IF NOT EXISTS(SELECT 1 FROM inventory_bagdisposition WHERE execution_id=execution.id AND organization_id=audit.organization_id)
      OR EXISTS(SELECT 1 FROM inventory_stockoperation WHERE write_off_void_id=audit.id)
      THEN RAISE EXCEPTION 'physical Bag disposal void is audit only'; END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO loss FROM inventory_lotwriteoff WHERE execution_id=execution.id;
  SELECT * INTO operation FROM inventory_stockoperation WHERE write_off_void_id=audit.id;
  IF loss.id IS NULL OR loss.organization_id IS DISTINCT FROM audit.organization_id OR operation.id IS NULL
    OR operation.organization_id IS DISTINCT FROM audit.organization_id OR operation.created_by_id IS DISTINCT FROM audit.created_by_id
    OR operation.source_kind<>'write_off_void' OR operation.source_id IS DISTINCT FROM audit.id
    OR operation.content_hash IS DISTINCT FROM audit.input_hash
    OR (SELECT COUNT(*) FROM inventory_stockmovement WHERE operation_id=operation.id)<>1
    OR NOT EXISTS(SELECT 1 FROM inventory_stockmovement movement WHERE movement.operation_id=operation.id
      AND movement.organization_id=audit.organization_id AND movement.created_by_id=audit.created_by_id
      AND movement.line_number=1 AND movement.lot_id=loss.lot_id AND movement.location_id=loss.location_id
      AND movement.assignment_id IS NULL AND movement.piece_id IS NOT DISTINCT FROM loss.piece_id
      AND movement.unit_version_id=loss.unit_version_id AND movement.quantity=loss.quantity)
    THEN RAISE EXCEPTION 'write-off void requires exactly one original inverse stock leg'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER inventory_writeoffvoid_guard BEFORE INSERT OR UPDATE OR DELETE ON inventory_writeoffvoid
FOR EACH ROW EXECUTE FUNCTION inventory_supply_insert_only();
CREATE CONSTRAINT TRIGGER inventory_writeoffvoid_complete AFTER INSERT ON inventory_writeoffvoid
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_write_off_void_complete();
CREATE CONSTRAINT TRIGGER inventory_writeoffvoid_operation_complete AFTER INSERT ON inventory_stockoperation
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_write_off_void_complete();
CREATE CONSTRAINT TRIGGER inventory_writeoffvoid_movement_complete AFTER INSERT ON inventory_stockmovement
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inventory_write_off_void_complete();
"""

REVERSE = """
DROP TRIGGER inventory_writeoffvoid_movement_complete ON inventory_stockmovement;
DROP TRIGGER inventory_writeoffvoid_operation_complete ON inventory_stockoperation;
DROP TRIGGER inventory_writeoffvoid_complete ON inventory_writeoffvoid;
DROP TRIGGER inventory_writeoffvoid_guard ON inventory_writeoffvoid;
DROP FUNCTION inventory_write_off_void_complete();
"""


def protect_reverse(apps: StateApps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    if apps.get_model("inventory", "WriteOffVoid").objects.exists():
        raise IrreversibleError(
            "Retain immutable write-off corrections and exact inverse stock legs."
        )


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("inventory", "0015_allocation_followups")]
    operations = [
        migrations.RunSQL(
            "CREATE UNIQUE INDEX CONCURRENTLY inventory_stockoperation_write_off_void_unique ON inventory_stockoperation(write_off_void_id)",
            "DROP INDEX CONCURRENTLY inventory_stockoperation_write_off_void_unique",
        ),
        migrations.RunSQL(
            "DO $$ BEGIN SET LOCAL lock_timeout='2s'; ALTER TABLE inventory_stockoperation ADD CONSTRAINT inventory_stockoperation_write_off_void_fk FOREIGN KEY(write_off_void_id) REFERENCES inventory_writeoffvoid(id) DEFERRABLE INITIALLY DEFERRED NOT VALID; END $$;",
            "DO $$ BEGIN SET LOCAL lock_timeout='2s'; ALTER TABLE inventory_stockoperation DROP CONSTRAINT inventory_stockoperation_write_off_void_fk; END $$;",
        ),
        migrations.RunSQL(
            "ALTER TABLE inventory_stockoperation VALIDATE CONSTRAINT inventory_stockoperation_write_off_void_fk; ALTER TABLE inventory_stockoperation VALIDATE CONSTRAINT stock_exact_source_branch;",
            migrations.RunSQL.noop,
        ),
        migrations.RunSQL(
            "DO $migration$ BEGIN SET LOCAL lock_timeout='2s'; " + GUARD + " END $migration$;",
            "DO $migration$ BEGIN SET LOCAL lock_timeout='2s'; " + REVERSE + " END $migration$;",
        ),
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
