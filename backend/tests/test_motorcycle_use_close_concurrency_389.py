"""Sync close retries on changed use history and retained motorcycle locks (#389)."""

import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.db import connection, transaction

from field_sync.models import FieldEvent
from field_sync.registry import HANDLERS
from shifts import services
from shifts.models import Motorcycle, ShiftMotorcycleUse
from tests.factories import FieldEventFactory, MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.shift_support import close_event
from tests.sync_support import make_phone

pytestmark = pytest.mark.django_db(transaction=True)
AT = datetime(2026, 11, 30, 18, tzinfo=UTC)
END_FIELDS = ["ended_event", "ended_at_device", "end_km"]


@pytest.fixture
def two_use_shift(org_a, make_member, monkeypatch):
    monkeypatch.setattr("django.utils.timezone.now", lambda: AT)
    phone = make_phone(
        lambda *args, **kwargs: grant_fleet_scope(make_member(*args, **kwargs)), org_a
    )
    shift = ShiftFactory(
        organization=org_a,
        courier=phone.user,
        device_id=phone.device_id,
        opened_at_device=AT - timedelta(hours=2),
    )
    replacement = MotorcycleFactory(organization=org_a)
    changed = FieldEventFactory(
        organization=org_a,
        created_by=phone.user,
        device_id=phone.device_id,
        shift_id=shift.pk,
        type="shift.motorcycle_change",
        device_time=AT - timedelta(hours=1),
    )
    first = shift.motorcycle_uses.get()
    first.ended_event = changed
    first.ended_at_device = changed.device_time
    first.end_km = 12_020
    first.save(update_fields=END_FIELDS)
    current = ShiftMotorcycleUse.objects.create(
        organization=org_a,
        created_by=phone.user,
        shift=shift,
        motorcycle=replacement,
        sequence=2,
        started_event=changed,
        started_at_device=changed.device_time,
        start_km=5_000,
        reason_code="flat_tire",
    )
    return SimpleNamespace(phone=phone, shift=shift, current=current)


def omit_earlier_review_locks(monkeypatch):
    # Exercise the lifecycle backstop even when earlier preparation retained no domain locks.
    handler = HANDLERS[("shift.close", 1)]
    monkeypatch.setitem(HANDLERS, ("shift.close", 1), replace(handler, review_adapter=None))


@pytest.mark.parametrize("returns_to_first", [False, True], ids=["new-motorcycle", "A-B-A"])
def test_sync_close_retries_if_use_history_changes_after_its_snapshot(
    two_use_shift, monkeypatch, returns_to_first
):
    frame = two_use_shift
    omit_earlier_review_locks(monkeypatch)
    destination = (
        frame.shift.motorcycle
        if returns_to_first
        else MotorcycleFactory(organization=frame.shift.organization)
    )
    changed = FieldEventFactory(
        organization=frame.shift.organization,
        created_by=frame.shift.courier,
        device=frame.shift.device,
        shift_id=frame.shift.pk,
        type="shift.motorcycle_change",
        device_time=AT - timedelta(minutes=30),
    )
    snapshot = threading.Barrier(2, timeout=10)
    committed = threading.Event()
    original = services.shift_motorcycles
    has_paused = False

    def pause_after_snapshot(shift):
        nonlocal has_paused
        motorcycles = original(shift)
        if not has_paused:
            has_paused = True
            snapshot.wait()
            assert committed.wait(timeout=10), "The changed use did not commit"
        return motorcycles

    monkeypatch.setattr(services, "shift_motorcycles", pause_after_snapshot)

    def change_motorcycle():
        try:
            snapshot.wait()
            with transaction.atomic():
                current = ShiftMotorcycleUse.objects.get(pk=frame.current.pk)
                current.ended_event = changed
                current.ended_at_device = changed.device_time
                current.end_km = 5_020
                current.save(update_fields=END_FIELDS)
                ShiftMotorcycleUse.objects.create(
                    organization=frame.shift.organization,
                    created_by=frame.shift.courier,
                    shift=frame.shift,
                    motorcycle=destination,
                    sequence=3,
                    started_event=changed,
                    started_at_device=changed.device_time,
                    start_km=12_020,
                    reason_code="other",
                    note="Replacement inspected and ready",
                )
            committed.set()
        finally:
            connection.close()

    capture = close_event(frame.shift.pk, odometer_km=12_040)
    with ThreadPoolExecutor(max_workers=1) as pool:
        writer = pool.submit(change_motorcycle)
        response = frame.phone.sync([capture])
        writer.result(timeout=10)

    assert (response.status_code, response.data.get("code")) == (429, "sync_in_progress")
    assert not FieldEvent.objects.filter(pk=capture["id"]).exists()
    frame.shift.refresh_from_db()
    assert frame.shift.status == "open"
    assert frame.shift.motorcycle_uses.get(ended_event__isnull=True).motorcycle_id == destination.pk


@pytest.mark.parametrize("keeps_review_preparation", [False, True], ids=["lifecycle", "normal"])
def test_sync_close_retries_while_a_used_motorcycle_is_held(
    two_use_shift, monkeypatch, settings, keeps_review_preparation
):
    frame = two_use_shift
    settings.SYNC_LOCK_TIMEOUT_MS = 50
    if not keeps_review_preparation:
        omit_earlier_review_locks(monkeypatch)
    # Normal preparation maps its retained-domain contention through the inventory wrapper.
    expected_code = "inventory_in_progress" if keeps_review_preparation else "sync_in_progress"
    retained, release = threading.Event(), threading.Event()

    def retain_motorcycle():
        try:
            with transaction.atomic():
                Motorcycle.objects.select_for_update().get(pk=frame.current.motorcycle_id)
                retained.set()
                assert release.wait(timeout=10), "The test did not release the motorcycle"
        finally:
            connection.close()

    capture = close_event(frame.shift.pk, odometer_km=5_020)
    with ThreadPoolExecutor(max_workers=1) as pool:
        holder = pool.submit(retain_motorcycle)
        try:
            assert retained.wait(timeout=10)
            response = frame.phone.sync([capture])
            assert (response.status_code, response.data.get("code")) == (429, expected_code)
        finally:
            release.set()
        holder.result(timeout=10)

    assert not FieldEvent.objects.filter(pk=capture["id"]).exists()
    frame.shift.refresh_from_db()
    assert frame.shift.status == "open"
    assert frame.shift.motorcycle_uses.get(ended_event__isnull=True).pk == frame.current.pk
