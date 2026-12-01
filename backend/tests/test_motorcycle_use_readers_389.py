"""Use history is authoritative for shift scope, safety and retained review locks."""

import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.db import connection, transaction

from analytics.filters import DashboardFilters
from analytics.permissions import OPERATIONS_READ
from analytics.selectors import operations_dashboard
from field_sync.envelope import describe_payload
from field_sync.exceptions import SyncInProgressError
from field_sync.registry import EventContext
from incidents.selectors import resource_context
from organizations.center_closure import closure_readiness
from organizations.demo_seed.credentials import _fleet_section
from organizations.models import Center
from organizations.scope import EffectiveScope
from reviews.inspection import inspect_shift, original_source_envelope
from reviews.scope import subject_facts, subject_facts_many
from reviews.transactions import review_transaction
from shifts.models import (
    Motorcycle,
    MotorcycleBlockEvent,
    MotorcycleCheck,
    Shift,
    ShiftMotorcycleUse,
)
from shifts.review import ShiftReviewAdapter
from shifts.validation import (
    ShiftDecisionRequest,
    decide_shift,
    shift_blockers,
    shift_scope_allows,
    validation_fingerprint,
)
from tests.factories import CatalogItemFactory, FieldEventFactory, MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import reviewer
from tracks.models import TrackSegment
from tracks.selectors import last_positions
from uploads.access import UploadActor
from uploads.targets import _event_dimensions


@pytest.fixture
def changed_shift(org_a, make_member, request):
    started = datetime(2026, 11, 1, 8, tzinfo=UTC)
    centers = [
        Center.objects.create(organization=org_a, code=f"USE-C{index}", name=f"Use center {index}")
        for index in range(2)
    ]
    first, second = [MotorcycleFactory(organization=org_a, center=center) for center in centers]
    payload = {"motorcycle_code": first.code, "odometer_km": 12000, "checks": []}
    shift = ShiftFactory(
        organization=org_a,
        motorcycle=first,
        opened_at_device=started,
        opened_event__device_time=started,
        opened_event__payload=payload,
        opened_event__payload_sha256=describe_payload(payload).sha256,
    )
    grant_fleet_scope(make_member(org_a, ("field_event.sync",), user=shift.courier))
    changed = started + timedelta(hours=1)
    change = FieldEventFactory(
        organization=org_a,
        created_by=shift.courier,
        device=shift.device,
        type="shift.motorcycle_change",
        device_time=changed,
    )
    first_use = shift.motorcycle_uses.get(sequence=1)
    first_use.ended_event = change
    first_use.ended_at_device = changed
    first_use.end_km = 12020
    first_use.save(update_fields=["ended_event", "ended_at_device", "end_km"])
    second_use = ShiftMotorcycleUse.objects.create(
        organization=org_a,
        created_by=shift.courier,
        shift=shift,
        motorcycle=second,
        sequence=2,
        started_event=change,
        started_at_device=changed,
        start_km=5000,
        reason_code="flat_tire",
    )
    if getattr(request, "param", "closed") == "open":
        return SimpleNamespace(shift=shift, first=first, second=second, changed=changed)
    closed = changed + timedelta(hours=1)
    payload = {"odometer_km": 5020, "note": "Completed replacement motorcycle use"}
    close = FieldEventFactory(
        organization=org_a,
        created_by=shift.courier,
        device=shift.device,
        type="shift.close",
        device_time=closed,
        payload=payload,
        payload_sha256=describe_payload(payload).sha256,
    )
    second_use.ended_event = close
    second_use.ended_at_device = closed
    second_use.end_km = 5020
    second_use.save(update_fields=["ended_event", "ended_at_device", "end_km"])
    shift.status = "closed"
    shift.closed_event = close
    shift.closed_at_device = closed
    shift.odometer_close_km = 5020
    shift.close_note = payload["note"]
    shift.save(
        update_fields=[
            "status",
            "closed_event",
            "closed_at_device",
            "odometer_close_km",
            "close_note",
        ]
    )
    return SimpleNamespace(shift=shift, first=first, second=second, close=close, changed=changed)


@pytest.mark.django_db
@pytest.mark.parametrize("changed_shift", ["open"], indirect=True)
@pytest.mark.parametrize("reader", ["dashboard", "center_closure"])
def test_open_shift_counts_follow_current_motorcycle_center(changed_shift, make_member, reader):
    frame = changed_shift
    _, member = grant_fleet_scope(make_member(frame.shift.organization, (OPERATIONS_READ,)))
    counts = []
    for motorcycle in (frame.first, frame.second):
        if reader == "center_closure":
            rows = closure_readiness(motorcycle.center)
            counts.append(next(row.count for row in rows if row.key == "open_shifts"))
        else:
            filters = DashboardFilters(
                frame.shift.opened_at_device.date(),
                frame.shift.opened_at_device.date(),
                "day",
                motorcycle.center_id,
                None,
            )
            dashboard = operations_dashboard(member, filters, frame.changed)
            counts.append(
                next(
                    row["value"]
                    for row in dashboard["indicators"]
                    if row["key"] == "couriers_in_field"
                )
            )

    assert counts == [0, 1]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("changed_shift", "filter_center", "grant_center", "expected_km"),
    [
        ("closed", None, None, 40),
        ("closed", 0, None, 20),
        ("closed", None, 1, 20),
        ("open", None, None, 20),
    ],
    indirect=["changed_shift"],
)
def test_fuel_chart_sums_ended_uses_with_each_motorcycles_odometer(
    changed_shift, make_member, filter_center, grant_center, expected_km
):
    frame = changed_shift
    motorcycles = (frame.first, frame.second)
    _, member = grant_fleet_scope(make_member(frame.shift.organization, (OPERATIONS_READ,)))
    if grant_center is not None:
        member.scope = {
            "centers": {"mode": "selected", "ids": [str(motorcycles[grant_center].center_id)]},
            "quadrants": {"mode": "all", "ids": []},
        }
        member.save(update_fields=["scope"])
    filters = DashboardFilters(
        frame.shift.opened_at_device.date(),
        frame.shift.opened_at_device.date(),
        "day",
        None if filter_center is None else motorcycles[filter_center].center_id,
        None,
    )

    dashboard = operations_dashboard(member, filters, frame.changed)

    fuel = next(row for row in dashboard["charts"] if row["key"] == "fuel_per_km")
    assert sum(row["km"] for row in fuel["table"]["rows"]) == expected_km


@pytest.mark.django_db
def test_demo_odometer_hints_group_by_each_used_motorcycle(changed_shift):
    frame = changed_shift

    lines = _fleet_section(SimpleNamespace(organization=frame.shift.organization))

    assert f"- {frame.first.code}: 12020 km" in lines
    assert f"- {frame.second.code}: 5020 km" in lines


@pytest.mark.django_db
def test_shift_scope_requires_every_used_motorcycle_center(changed_shift):
    frame = changed_shift
    scope = EffectiveScope(
        (
            (
                frozenset({"shift.read"}),
                {
                    "centers": {"mode": "selected", "ids": [str(frame.first.center_id)]},
                    "quadrants": {"mode": "all", "ids": []},
                },
            ),
        )
    )

    assert not shift_scope_allows(scope, frame.shift, "shift.read")


@pytest.mark.django_db
def test_secondary_motorcycle_fault_blocks_and_invalidates_shift_validation(changed_shift):
    frame = changed_shift
    fingerprint = validation_fingerprint(frame.shift)
    MotorcycleBlockEvent.objects.create(
        organization=frame.shift.organization,
        motorcycle=frame.second,
        action="block",
        blocked_reason="out_of_service",
        reason="Replacement motorcycle needs inspection",
    )

    assert "motorcycle_safety_hold" in shift_blockers(frame.shift)
    assert validation_fingerprint(frame.shift) != fingerprint


@pytest.mark.django_db
def test_later_use_checks_do_not_change_the_original_opening_materialization(changed_shift):
    shift = changed_shift.shift
    MotorcycleCheck.objects.create(
        organization=shift.organization,
        shift=shift,
        use=shift.motorcycle_uses.get(sequence=2),
        item=CatalogItemFactory(
            organization=shift.organization, catalog__organization=shift.organization
        ),
        result="ok",
    )
    source = shift.opened_event
    envelope = replace(original_source_envelope(source), shift_id=shift.pk)

    assert inspect_shift(source, envelope).state == "complete_owned"


def test_shift_inspection_rejects_unregistered_types_before_selecting_a_lifecycle():
    source = SimpleNamespace(type="shift.motorcycle_change")

    with pytest.raises(ValueError, match="Unsupported shift review event type"):
        inspect_shift(source, SimpleNamespace())


@pytest.mark.django_db
@pytest.mark.parametrize("reader", ["single", "batch", "incident", "evidence", "position"])
def test_readers_attribute_the_capture_to_its_motorcycle_use(changed_shift, reader):
    frame = changed_shift
    if reader in {"single", "batch"}:
        envelope = replace(original_source_envelope(frame.close), shift_id=frame.shift.pk)
        facts = (
            subject_facts(frame.shift.organization, envelope)
            if reader == "single"
            else subject_facts_many(frame.shift.organization, [envelope])[envelope.id]
        )
        assert facts.resource_id == frame.second.pk
    elif reader == "incident":
        context = resource_context(
            frame.shift.organization, {}, frame.shift.pk, device_time=frame.close.device_time
        )
        assert context.center_id == frame.second.center_id
    elif reader == "evidence":
        source = FieldEventFactory(
            organization=frame.shift.organization,
            type="incident.report",
            payload={},
            shift_id=frame.shift.pk,
            device_time=frame.close.device_time,
        )
        assert _event_dimensions(source) == (str(frame.second.center_id), None)
    else:
        TrackSegment.objects.create(
            organization=frame.shift.organization,
            field_event=FieldEventFactory(organization=frame.shift.organization),
            shift=frame.shift,
            courier=frame.shift.courier,
            started_at_device=frame.close.device_time,
            ended_at_device=frame.close.device_time,
            position_count=1,
            positions=[[0, 19.1, -99.1, 5]],
        )
        assert (
            last_positions(Shift.objects.filter(pk=frame.shift.pk))[0]["motorcycle_code"]
            == frame.second.code
        )


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("operation", ["decide", "prepare_close"])
def test_review_retries_when_any_used_motorcycle_is_locked(changed_shift, make_member, operation):
    frame = changed_shift
    actor = reviewer(frame.shift.organization, make_member)
    retained, release = threading.Event(), threading.Event()

    def review():
        if operation == "decide":
            decide_shift(
                actor, frame.shift.pk, ShiftDecisionRequest("observe", 0, "Review all uses")
            )
            return
        ctx = EventContext(
            frame.shift.organization,
            frame.shift.courier,
            frame.shift.device,
            replace(original_source_envelope(frame.close), shift_id=frame.shift.pk),
            frame.close.server_received_at,
        )
        with review_transaction(
            UploadActor(frame.shift.courier, frame.shift.organization),
            frame.close,
            {frame.shift.opened_event_id},
        ):
            ShiftReviewAdapter().prepare_boundary(ctx, frame.close.payload)

    def retain_motorcycle():
        try:
            with transaction.atomic():
                Motorcycle.objects.select_for_update().get(pk=frame.second.pk)
                retained.set()
                assert release.wait(timeout=10), "The test did not release the motorcycle"
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=1) as pool:
        holder = pool.submit(retain_motorcycle)
        try:
            assert retained.wait(timeout=10)
            with pytest.raises(SyncInProgressError):
                review()
        finally:
            release.set()
        holder.result(timeout=10)
