"""Legacy motorcycle-use backfill, retained provenance and lossless reversal (#389)."""

from datetime import UTC, datetime, timedelta

import pytest
from django.db import connection, transaction
from django.db.migrations.exceptions import IrreversibleError
from django.db.migrations.executor import MigrationExecutor

from shifts.models import MotorcycleCheck, ShiftMotorcycleUse
from tests.factories import (
    DeviceFactory,
    FieldEventFactory,
    MotorcycleFactory,
    ShiftFactory,
    UserFactory,
)
from tests.shift_support import make_check_items

PREVIOUS = [("shifts", "0005_readable_codes")]
CURRENT = ("shifts", "0006_shift_motorcycle_use")
AT = datetime(2026, 11, 30, 18, tzinfo=UTC)
GUARDS_SQL = """
    SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid)
    FROM pg_constraint WHERE conrelid IN (
        'shifts_motorcycle'::regclass, 'shifts_shift'::regclass,
        'shifts_shiftmotorcycleuse'::regclass, 'shifts_motorcyclecheck'::regclass
    )
    UNION ALL
    SELECT tgrelid::regclass::text, tgname, pg_get_triggerdef(oid)
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (
        'shifts_motorcycle'::regclass, 'shifts_shift'::regclass,
        'shifts_shiftmotorcycleuse'::regclass, 'shifts_motorcyclecheck'::regclass
    )
    ORDER BY 1, 2, 3
"""


def legacy_shift(old_apps, organization, *, is_closed):
    actor = UserFactory()
    device = DeviceFactory(organization=organization, created_by=actor)
    motorcycle = MotorcycleFactory(organization=organization)
    common = {"organization": organization, "created_by": actor, "device": device}
    opening = FieldEventFactory(**common, type="shift.open", device_time=AT)
    closing = (
        FieldEventFactory(**common, type="shift.close", device_time=AT + timedelta(hours=8))
        if is_closed
        else None
    )
    shift_model = old_apps.get_model("shifts", "Shift")
    return shift_model.objects.create(
        organization_id=organization.pk,
        created_by_id=actor.pk,
        courier_id=actor.pk,
        device_id=device.pk,
        motorcycle_id=motorcycle.pk,
        code="JOR-CLOSED-389" if is_closed else "JOR-OPEN-389",
        status="closed" if is_closed else "open",
        opened_event_id=opening.pk,
        opened_at_device=AT,
        odometer_open_km=12_000,
        open_note="Retained original opening note",
        closed_event_id=closing.pk if closing else None,
        closed_at_device=closing.device_time if closing else None,
        odometer_close_km=12_080 if closing else None,
        close_note="Retained original closing note" if closing else "",
    )


@pytest.mark.django_db(transaction=True)
def test_migration_backfills_open_and_closed_shifts_and_roundtrip_retains_original_provenance(
    org_a, monkeypatch
):
    monkeypatch.setattr("django.utils.timezone.now", lambda: AT)
    item = make_check_items(org_a)["tires"]
    executor = MigrationExecutor(connection)
    migration = executor.loader.get_migration(*CURRENT)
    applied = set(executor.recorder.applied_migrations())
    assert [
        (step.app_label, step.name, backwards)
        for step, backwards in executor.migration_plan(PREVIOUS)
    ] == [(*CURRENT, True)]
    prior_targets = [leaf for leaf in executor.loader.graph.leaf_nodes() if leaf != CURRENT]
    prior_state = executor.loader.project_state([*prior_targets, *PREVIOUS])
    try:
        legacy_state = executor.unapply_migration(prior_state.clone(), migration)
        old_apps = legacy_state.apps
        shift_model = old_apps.get_model("shifts", "Shift")
        check_model = old_apps.get_model("shifts", "MotorcycleCheck")
        shifts = [legacy_shift(old_apps, org_a, is_closed=closed) for closed in (False, True)]
        for shift in shifts:
            check_model.objects.create(
                organization_id=org_a.pk,
                created_by_id=shift.created_by_id,
                shift_id=shift.pk,
                item_id=item.pk,
                result="minor",
                note="Retained original checklist observation",
            )
        retained_shifts = list(shift_model.objects.order_by("pk").values())
        retained_checks = list(check_model.objects.order_by("pk").values())

        executor.apply_migration(prior_state.clone(), migration)

        assert ShiftMotorcycleUse.objects.count() == len(shifts)
        for shift in shifts:
            use = ShiftMotorcycleUse.objects.get(shift_id=shift.pk)
            assert (
                use.organization_id,
                use.created_by_id,
                use.created_at,
                use.motorcycle_id,
                use.sequence,
                use.started_event_id,
                use.started_at_device,
                use.start_km,
                use.reason_code,
                use.note,
                use.ended_event_id,
                use.ended_at_device,
                use.end_km,
            ) == (
                org_a.pk,
                shift.created_by_id,
                shift.created_at,
                shift.motorcycle_id,
                1,
                shift.opened_event_id,
                shift.opened_at_device,
                shift.odometer_open_km,
                "",
                shift.open_note,
                shift.closed_event_id,
                shift.closed_at_device,
                shift.odometer_close_km,
            )
        assert list(MotorcycleCheck.objects.order_by("pk").values()) == [
            {**check, "use_id": None} for check in retained_checks
        ]

        reversed_state = executor.unapply_migration(prior_state.clone(), migration)
        assert set(executor.recorder.applied_migrations()) == applied - {CURRENT}
        restored_shifts = reversed_state.apps.get_model("shifts", "Shift")
        restored_checks = reversed_state.apps.get_model("shifts", "MotorcycleCheck")
        assert list(restored_shifts.objects.order_by("pk").values()) == retained_shifts
        assert list(restored_checks.objects.order_by("pk").values()) == retained_checks
        executor.apply_migration(prior_state.clone(), migration)
        assert ShiftMotorcycleUse.objects.count() == len(shifts)
        assert set(executor.recorder.applied_migrations()) == applied
    finally:
        if CURRENT not in executor.recorder.applied_migrations():
            executor.apply_migration(prior_state.clone(), migration)


@pytest.mark.parametrize("new_fact", ["second_use", "attributed_check"])
@pytest.mark.django_db(transaction=True)
def test_migration_reverse_refuses_discarding_new_use_facts(org_a, new_fact):
    shift = ShiftFactory(organization=org_a)
    first = shift.motorcycle_uses.get()
    if new_fact == "second_use":
        changed = FieldEventFactory(
            organization=org_a,
            created_by=shift.courier,
            device=shift.device,
            type="shift.motorcycle_change",
            device_time=shift.opened_at_device,
        )
        first.ended_event = changed
        first.ended_at_device = changed.device_time
        first.end_km = first.start_km
        first.save(update_fields=["ended_event", "ended_at_device", "end_km"])
        ShiftMotorcycleUse.objects.create(
            organization=org_a,
            created_by=shift.created_by,
            shift=shift,
            motorcycle=MotorcycleFactory(organization=org_a),
            sequence=2,
            started_event=changed,
            started_at_device=changed.device_time,
            start_km=5_000,
            reason_code="flat_tire",
            note="Retained second use",
        )
    else:
        MotorcycleCheck.objects.create(
            organization=org_a,
            created_by=shift.created_by,
            shift=shift,
            use=first,
            item=make_check_items(org_a)["tires"],
            result="ok",
        )
    retained_uses = list(ShiftMotorcycleUse.objects.order_by("pk").values())
    retained_checks = list(MotorcycleCheck.objects.order_by("pk").values())
    executor = MigrationExecutor(connection)
    applied = set(executor.recorder.applied_migrations())
    with connection.cursor() as cursor:
        cursor.execute(GUARDS_SQL)
        retained_guards = cursor.fetchall()
    prior_targets = [leaf for leaf in executor.loader.graph.leaf_nodes() if leaf != CURRENT]
    prior_state = executor.loader.project_state([*prior_targets, *PREVIOUS])
    migration = executor.loader.get_migration(*CURRENT)

    # The roundtrip owns recorder and DDL integration; these cases own the real reverse guard.
    with (
        transaction.atomic(),
        pytest.raises(IrreversibleError),
        connection.schema_editor(atomic=migration.atomic) as schema_editor,
    ):
        migration.unapply(prior_state, schema_editor)

    assert set(executor.recorder.applied_migrations()) == applied
    assert list(ShiftMotorcycleUse.objects.order_by("pk").values()) == retained_uses
    assert list(MotorcycleCheck.objects.order_by("pk").values()) == retained_checks
    with connection.cursor() as cursor:
        cursor.execute(GUARDS_SQL)
        assert cursor.fetchall() == retained_guards
