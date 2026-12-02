"""Historical uses own fuel, safety and odometer facts even after a motorcycle change."""

import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pytest

from field_sync.envelope import BatchContext, EventEnvelope, describe_payload
from field_sync.exceptions import EventRejected
from field_sync.registry import EventContext
from fleet.fuel_services import apply_fuel_load
from fleet.models import FuelLoad, ServiceRecord
from shifts.guard import check_event_shift
from shifts.models import ShiftMotorcycleUse
from shifts.selectors import highest_recorded_km, open_shift_snapshot
from tests.factories import FieldEventFactory, MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope

pytestmark = pytest.mark.django_db

OPENED_AT = datetime(2026, 11, 30, 8, tzinfo=UTC)
CHANGED_AT = OPENED_AT + timedelta(hours=1)
CLOSED_AT = CHANGED_AT + timedelta(hours=1)


@pytest.fixture
def changed_shift(org_a, make_member):
    courier, _membership = grant_fleet_scope(make_member(org_a, ["field_event.sync"]))
    shift = ShiftFactory(
        organization=org_a,
        courier=courier,
        opened_at_device=OPENED_AT,
        opened_event__device_time=OPENED_AT,
        odometer_open_km=10_000,
    )
    first = shift.motorcycle_uses.get()
    boundary = FieldEventFactory(
        organization=org_a,
        created_by=shift.courier,
        device=shift.device,
        device_time=CHANGED_AT,
    )
    first.ended_event = boundary
    first.ended_at_device = CHANGED_AT
    first.end_km = 10_100
    first.save(update_fields=["ended_event", "ended_at_device", "end_km"])
    second = ShiftMotorcycleUse.objects.create(
        organization=org_a,
        created_by=shift.courier,
        shift=shift,
        motorcycle=MotorcycleFactory(organization=org_a),
        sequence=2,
        started_event=boundary,
        started_at_device=CHANGED_AT,
        start_km=100,
        reason_code="other",
        note="Synthetic motorcycle boundary",
    )
    return shift, first, second


def capture(shift, device_time):
    envelope = EventEnvelope(
        index=0,
        id=uuid.uuid4(),
        type="fuel.load",
        schema_version=1,
        device_time=device_time,
        payload={},
        payload_info=describe_payload({}),
        rules_version="rules-1",
        catalog_version="catalog-1",
        manual_capture=False,
        shift_id=shift.pk,
    )
    return EventContext(
        shift.organization,
        shift.courier,
        shift.device,
        envelope,
        CLOSED_AT,
    )


def save_fuel(ctx, motorcycle, km):
    FieldEventFactory(
        id=ctx.envelope.id,
        organization=ctx.organization,
        created_by=ctx.user,
        device=ctx.device,
        type="fuel.load",
        device_time=ctx.envelope.device_time,
    )
    apply_fuel_load(
        ctx,
        {
            "motorcycle_id": motorcycle.code,
            "litres": Decimal("1.000"),
            "amount": Decimal("25.00"),
            "currency": "MXN",
            "odometer_km": km,
            "receipt_upload_id": None,
            "is_full_refill": True,
        },
    )
    return FuelLoad.objects.get(event_id=ctx.envelope.id)


def test_fuel_keeps_the_motorcycle_and_baseline_of_its_capture_use(changed_shift):
    shift, first, second = changed_shift

    previous = save_fuel(
        capture(shift, CHANGED_AT - timedelta(minutes=1)), first.motorcycle, 10_100
    )
    current = save_fuel(capture(shift, CHANGED_AT), second.motorcycle, 110)

    assert previous.motorcycle == first.motorcycle
    assert current.motorcycle == second.motorcycle
    assert current.baseline is None
    assert current.efficiency_status == "unavailable"
    assert not current.provisional


def test_fuel_rejects_the_previous_motorcycle_at_the_change_boundary(changed_shift):
    shift, first, _ = changed_shift

    with pytest.raises(EventRejected) as mismatch:
        save_fuel(capture(shift, CHANGED_AT), first.motorcycle, 10_100)

    assert mismatch.value.code == "fuel_motorcycle_mismatch"
    assert not FuelLoad.objects.exists()


@pytest.mark.parametrize("blocked_sequence", [1, 2])
def test_safety_guard_follows_capture_use_on_both_sides_of_change(changed_shift, blocked_sequence):
    shift, first, second = changed_shift
    blocked = first.motorcycle if blocked_sequence == 1 else second.motorcycle
    blocked.is_blocked = True
    blocked.blocked_reason = "out_of_service"
    blocked.save(update_fields=["is_blocked", "blocked_reason"])

    before = check_event_shift(
        shift.organization,
        shift.courier,
        capture(shift, CHANGED_AT - timedelta(seconds=1)).envelope,
    )
    after = check_event_shift(
        shift.organization, shift.courier, capture(shift, CHANGED_AT).envelope
    )

    assert (None if before is None else before.code) == (
        "motorcycle_safety_hold" if blocked_sequence == 1 else None
    )
    assert (None if after is None else after.code) == (
        "motorcycle_safety_hold" if blocked_sequence == 2 else None
    )


def test_final_close_boundary_keeps_safety_and_after_close_review(changed_shift):
    shift, _, second = changed_shift
    closing = FieldEventFactory(
        organization=shift.organization,
        created_by=shift.courier,
        device=shift.device,
        type="shift.close",
        device_time=CLOSED_AT,
    )
    second.ended_event = closing
    second.ended_at_device = CLOSED_AT
    second.end_km = 120
    second.save(update_fields=["ended_event", "ended_at_device", "end_km"])
    shift.status = "closed"
    shift.closed_event = closing
    shift.closed_at_device = CLOSED_AT
    shift.odometer_close_km = 120
    shift.save(update_fields=["status", "closed_event", "closed_at_device", "odometer_close_km"])
    second.motorcycle.is_blocked = True
    second.motorcycle.blocked_reason = "out_of_service"
    second.motorcycle.save(update_fields=["is_blocked", "blocked_reason"])

    exact = check_event_shift(shift.organization, shift.courier, capture(shift, CLOSED_AT).envelope)
    after = check_event_shift(
        shift.organization,
        shift.courier,
        capture(shift, CLOSED_AT + timedelta(seconds=1)).envelope,
    )

    assert exact.code == "motorcycle_safety_hold"
    assert after.code == "motorcycle_safety_hold"
    second.motorcycle.is_blocked = False
    second.motorcycle.blocked_reason = ""
    second.motorcycle.save(update_fields=["is_blocked", "blocked_reason"])
    cleared = check_event_shift(
        shift.organization,
        shift.courier,
        capture(shift, CLOSED_AT + timedelta(seconds=1)).envelope,
    )
    assert cleared.code == "captured_after_shift_close"


def test_single_use_preserves_safety_with_a_capture_clock_before_opening(org_a):
    shift = ShiftFactory(
        organization=org_a,
        opened_at_device=OPENED_AT,
        motorcycle__is_blocked=True,
        motorcycle__blocked_reason="out_of_service",
    )

    signal = check_event_shift(
        org_a, shift.courier, capture(shift, OPENED_AT - timedelta(minutes=1)).envelope
    )

    assert signal.code == "motorcycle_safety_hold"


def test_odometer_maximum_retains_each_use_and_other_fleet_readings(changed_shift):
    _, first, second = changed_shift
    ServiceRecord.objects.create(
        organization=second.organization,
        motorcycle=second.motorcycle,
        kind="routine",
        performed_at=date(2026, 11, 30),
        odometer_km=130,
    )

    assert highest_recorded_km(first.motorcycle) == 10_100
    assert highest_recorded_km(second.motorcycle) == 130


def test_recovery_snapshot_shows_current_use_start_and_motorcycle(changed_shift):
    shift, _, second = changed_shift
    batch = BatchContext(shift.organization, shift.courier, shift.device, CLOSED_AT, CLOSED_AT)

    snapshot = open_shift_snapshot(batch)

    assert snapshot["motorcycle_code"] == second.motorcycle.code
    assert snapshot["current_start_km"] == 100
    assert snapshot["opened_at_device"] == OPENED_AT.isoformat()
