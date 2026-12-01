"""Atomic shift-use cutover; pause sync writers until matching code is deployed.

The original rows/checks are never rewritten. Downgrade refuses facts the old
schema cannot represent. Metadata locks fail fast after two seconds.
"""

import django.db.models.deletion
import uuid
from django.conf import settings
from django.db import migrations, models
from django.db.migrations.exceptions import IrreversibleError


MOVE_CONSTRAINTS_SQL = """
CREATE UNIQUE INDEX check_unique_opening_item ON shifts_motorcyclecheck (shift_id, item_id)
    WHERE use_id IS NULL;
CREATE UNIQUE INDEX check_unique_use_item ON shifts_motorcyclecheck (use_id, item_id)
    WHERE use_id IS NOT NULL;
ALTER TABLE shifts_motorcyclecheck DROP CONSTRAINT check_unique_item_per_shift;
DROP INDEX shift_one_open_per_motorcycle;
"""
RESTORE_CONSTRAINTS_SQL = """
CREATE UNIQUE INDEX shift_one_open_per_motorcycle ON shifts_shift (motorcycle_id)
    WHERE status = 'open';
ALTER TABLE shifts_motorcyclecheck ADD CONSTRAINT check_unique_item_per_shift
    UNIQUE (shift_id, item_id);
DROP INDEX check_unique_use_item;
DROP INDEX check_unique_opening_item;
"""
GUARD_SQL = """
ALTER TABLE shifts_shiftmotorcycleuse ADD CONSTRAINT use_shift_same_org
    FOREIGN KEY (organization_id, shift_id) REFERENCES shifts_shift (organization_id, id)
    DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE shifts_shiftmotorcycleuse ADD CONSTRAINT use_motorcycle_same_org
    FOREIGN KEY (organization_id, motorcycle_id) REFERENCES shifts_motorcycle (organization_id, id)
    DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE shifts_motorcyclecheck ADD CONSTRAINT check_use_same_shift_org
    FOREIGN KEY (organization_id, shift_id, use_id)
    REFERENCES shifts_shiftmotorcycleuse (organization_id, shift_id, id)
    DEFERRABLE INITIALLY DEFERRED;
CREATE FUNCTION shifts_motorcycleuse_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'motorcycle uses are never deleted';
    END IF;
    IF OLD.ended_event_id IS NOT NULL
       OR NEW.ended_event_id IS NULL OR NEW.ended_at_device IS NULL OR NEW.end_km IS NULL
       OR (to_jsonb(NEW) - 'ended_event_id' - 'ended_at_device' - 'end_km')
          IS DISTINCT FROM (to_jsonb(OLD) - 'ended_event_id' - 'ended_at_device' - 'end_km') THEN
        RAISE EXCEPTION 'motorcycle uses are insert-only (only an open use can be ended once)';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER shifts_shiftmotorcycleuse_guard BEFORE UPDATE OR DELETE ON shifts_shiftmotorcycleuse
    FOR EACH ROW EXECUTE FUNCTION shifts_motorcycleuse_guard();
ALTER TABLE shifts_shiftmotorcycleuse ADD CONSTRAINT use_started_event_same_org
    FOREIGN KEY (organization_id, started_event_id)
    REFERENCES field_sync_fieldevent (organization_id, id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE shifts_shiftmotorcycleuse ADD CONSTRAINT use_ended_event_same_org
    FOREIGN KEY (organization_id, ended_event_id)
    REFERENCES field_sync_fieldevent (organization_id, id) DEFERRABLE INITIALLY DEFERRED;
"""
DROP_GUARD_SQL = """
ALTER TABLE shifts_motorcyclecheck DROP CONSTRAINT check_use_same_shift_org;
ALTER TABLE shifts_shiftmotorcycleuse DROP CONSTRAINT use_motorcycle_same_org;
ALTER TABLE shifts_shiftmotorcycleuse DROP CONSTRAINT use_shift_same_org;
ALTER TABLE shifts_shiftmotorcycleuse DROP CONSTRAINT use_ended_event_same_org;
ALTER TABLE shifts_shiftmotorcycleuse DROP CONSTRAINT use_started_event_same_org;
DROP TRIGGER shifts_shiftmotorcycleuse_guard ON shifts_shiftmotorcycleuse;
DROP FUNCTION shifts_motorcycleuse_guard();
"""


def backfill_uses(apps, schema_editor):
    shift_model = apps.get_model("shifts", "Shift")
    use_model = apps.get_model("shifts", "ShiftMotorcycleUse")
    alias = schema_editor.connection.alias
    batch = []
    for shift in shift_model.objects.using(alias).iterator(chunk_size=1000):
        batch.append(
            use_model(
                organization_id=shift.organization_id,
                created_by_id=shift.created_by_id,
                shift_id=shift.pk,
                motorcycle_id=shift.motorcycle_id,
                sequence=1,
                started_event_id=shift.opened_event_id,
                started_at_device=shift.opened_at_device,
                start_km=shift.odometer_open_km,
                reason_code="",
                note=shift.open_note,
                ended_event_id=shift.closed_event_id,
                ended_at_device=shift.closed_at_device,
                end_km=shift.odometer_close_km,
            )
        )
        if len(batch) == 1000:
            use_model.objects.using(alias).bulk_create(batch)
            batch = []
    if batch:
        use_model.objects.using(alias).bulk_create(batch)
    # auto_now_add runs on bulk inserts; preserve the original audit instant before the guard.
    schema_editor.execute("""UPDATE shifts_shiftmotorcycleuse AS u SET created_at = s.created_at
        FROM shifts_shift AS s WHERE u.shift_id = s.id""")
    # Resolve deferred FK checks before later ALTER TABLE statements in this atomic migration.
    schema_editor.execute("SET CONSTRAINTS ALL IMMEDIATE")
    schema_editor.execute("SET CONSTRAINTS ALL DEFERRED")


def ensure_reversible(apps, schema_editor):
    schema_editor.execute("""DO $$ BEGIN
        SET LOCAL lock_timeout = '2s';
        LOCK TABLE shifts_motorcycle, shifts_shift, shifts_shiftmotorcycleuse, shifts_motorcyclecheck
            IN SHARE ROW EXCLUSIVE MODE;
    END $$;""")
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("""SELECT EXISTS (
            SELECT 1 FROM shifts_shiftmotorcycleuse u JOIN shifts_shift s ON s.id = u.shift_id
            WHERE u.sequence <> 1 OR u.motorcycle_id IS DISTINCT FROM s.motorcycle_id
                OR u.organization_id IS DISTINCT FROM s.organization_id
                OR u.started_event_id IS DISTINCT FROM s.opened_event_id
                OR u.started_at_device IS DISTINCT FROM s.opened_at_device
                OR u.start_km IS DISTINCT FROM s.odometer_open_km
                OR u.ended_event_id IS DISTINCT FROM s.closed_event_id
                OR u.ended_at_device IS DISTINCT FROM s.closed_at_device
                OR u.end_km IS DISTINCT FROM s.odometer_close_km
                OR u.reason_code <> '' OR u.note IS DISTINCT FROM s.open_note
            UNION ALL
            SELECT 1 FROM shifts_motorcyclecheck WHERE use_id IS NOT NULL
        )""")
        if cursor.fetchone()[0]:
            raise IrreversibleError("Motorcycle use facts cannot be represented by shifts 0005")


class Migration(migrations.Migration):
    dependencies = [
        ("catalogs", "0006_catalog_revision_and_item_deactivation"),
        ("field_sync", "0007_org_id_unique_targets"),
        ("organizations", "0009_org_id_unique_targets"),
        ("shifts", "0005_readable_codes"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunSQL(
            """DO $$ BEGIN
                SET LOCAL lock_timeout = '2s';
                LOCK TABLE shifts_motorcycle, shifts_shift, shifts_motorcyclecheck IN SHARE ROW EXCLUSIVE MODE;
            END $$;""",
            migrations.RunSQL.noop,
        ),
        migrations.AddConstraint(
            model_name="motorcycle",
            constraint=models.UniqueConstraint(
                fields=["organization", "id"], name="motorcycle_org_id_unique"
            ),
        ),
        migrations.AddConstraint(
            model_name="shift",
            constraint=models.UniqueConstraint(
                fields=["organization", "id"], name="shift_org_id_unique"
            ),
        ),
        migrations.CreateModel(
            name="ShiftMotorcycleUse",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("sequence", models.PositiveIntegerField()),
                ("started_at_device", models.DateTimeField()),
                ("start_km", models.PositiveIntegerField()),
                ("reason_code", models.CharField(blank=True, max_length=64)),
                ("note", models.CharField(blank=True, max_length=500)),
                ("ended_at_device", models.DateTimeField(blank=True, null=True)),
                ("end_km", models.PositiveIntegerField(blank=True, null=True)),
            ],
            options={
                "ordering": ["sequence", "id"],
                "abstract": False,
                "base_manager_name": "objects",
            },
        ),
        migrations.AddField(
            model_name="shiftmotorcycleuse",
            name="created_by",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="+",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="shiftmotorcycleuse",
            name="ended_event",
            field=models.OneToOneField(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="+",
                to="field_sync.fieldevent",
            ),
        ),
        migrations.AddField(
            model_name="shiftmotorcycleuse",
            name="motorcycle",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="motorcycle_uses",
                to="shifts.motorcycle",
            ),
        ),
        migrations.AddField(
            model_name="shiftmotorcycleuse",
            name="organization",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="+",
                to="organizations.organization",
            ),
        ),
        migrations.AddField(
            model_name="shiftmotorcycleuse",
            name="shift",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="motorcycle_uses",
                to="shifts.shift",
            ),
        ),
        migrations.AddField(
            model_name="shiftmotorcycleuse",
            name="started_event",
            field=models.OneToOneField(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="+",
                to="field_sync.fieldevent",
            ),
        ),
        migrations.AddField(
            model_name="motorcyclecheck",
            name="use",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="checks",
                to="shifts.shiftmotorcycleuse",
            ),
        ),
        migrations.RunPython(backfill_uses, migrations.RunPython.noop),
        migrations.SeparateDatabaseAndState(
            database_operations=[migrations.RunSQL(MOVE_CONSTRAINTS_SQL, RESTORE_CONSTRAINTS_SQL)],
            state_operations=[
                migrations.RemoveConstraint("shift", "shift_one_open_per_motorcycle"),
                migrations.RemoveConstraint("motorcyclecheck", "check_unique_item_per_shift"),
                migrations.AddConstraint(
                    "motorcyclecheck",
                    models.UniqueConstraint(
                        fields=["shift", "item"],
                        condition=models.Q(use__isnull=True),
                        name="check_unique_opening_item",
                    ),
                ),
                migrations.AddConstraint(
                    "motorcyclecheck",
                    models.UniqueConstraint(
                        fields=["use", "item"],
                        condition=models.Q(use__isnull=False),
                        name="check_unique_use_item",
                    ),
                ),
            ],
        ),
        migrations.AddConstraint(
            model_name="shiftmotorcycleuse",
            constraint=models.UniqueConstraint(
                fields=("shift", "sequence"), name="use_unique_shift_sequence"
            ),
        ),
        migrations.AddConstraint(
            model_name="shiftmotorcycleuse",
            constraint=models.UniqueConstraint(
                condition=models.Q(("ended_event__isnull", True)),
                fields=("motorcycle",),
                name="use_one_open_per_motorcycle",
            ),
        ),
        migrations.AddConstraint(
            model_name="shiftmotorcycleuse",
            constraint=models.UniqueConstraint(
                condition=models.Q(("ended_event__isnull", True)),
                fields=("shift",),
                name="use_one_open_per_shift",
            ),
        ),
        migrations.AddConstraint(
            model_name="shiftmotorcycleuse",
            constraint=models.CheckConstraint(
                condition=models.Q(
                    models.Q(
                        ("end_km__isnull", True),
                        ("ended_at_device__isnull", True),
                        ("ended_event__isnull", True),
                    ),
                    models.Q(
                        ("end_km__isnull", False),
                        ("ended_at_device__isnull", False),
                        ("ended_event__isnull", False),
                    ),
                    _connector="OR",
                ),
                name="use_end_fields_consistent",
            ),
        ),
        migrations.AddConstraint(
            model_name="shiftmotorcycleuse",
            constraint=models.UniqueConstraint(
                fields=["organization", "shift", "id"], name="use_org_shift_id_unique"
            ),
        ),
        migrations.RunSQL(GUARD_SQL, DROP_GUARD_SQL),
        migrations.RunPython(migrations.RunPython.noop, ensure_reversible),
    ]
