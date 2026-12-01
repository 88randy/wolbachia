"""Motorcycle changes serialize with close, open and other changes (#389)."""

import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.db import connection, transaction

from catalogs.seeds import seed_default_catalogs
from field_sync.models import FieldEvent
from field_sync.registry import HANDLERS
from shifts.models import Motorcycle, Shift, ShiftMotorcycleUse
from tests.factories import MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.shift_support import close_event, open_event
from tests.sync_support import event, make_phone, second_device_of

pytestmark = pytest.mark.django_db(transaction=True)
AT = datetime(2026, 11, 30, 18, tzinfo=UTC)


@pytest.fixture
def make_member(make_member):
    return lambda *args, **kwargs: grant_fleet_scope(make_member(*args, **kwargs))


@pytest.fixture
def frame(org_a, make_member, monkeypatch, settings):
    monkeypatch.setattr("django.utils.timezone.now", lambda: AT)
    monkeypatch.setattr("incidents.tasks.publish_incident_notices.delay", lambda *args: None)
    settings.SYNC_LOCK_TIMEOUT_MS = 50
    seed_default_catalogs(org_a)
    phone = make_phone(make_member, org_a)
    shift = ShiftFactory(
        organization=org_a,
        courier=phone.user,
        device_id=phone.device_id,
        opened_at_device=AT - timedelta(hours=2),
    )
    target = MotorcycleFactory(organization=org_a)
    return SimpleNamespace(phone=phone, shift=shift, target=target)


def change_event(shift, target):
    return event(
        type="shift.motorcycle_change",
        shift_id=str(shift.pk),
        payload={
            "from_motorcycle_code": shift.motorcycle.code,
            "from_odometer_km": 12_020,
            "to_motorcycle_code": target.code,
            "to_odometer_km": 5_000,
            "reason_code": "flat_tire",
            "note": "",
            "to_checks": [],
        },
    )


def race_then_retry(monkeypatch, contenders, first):
    """Retain the winner's real transaction until the other connection observes contention."""
    second = next(kind for kind in contenders if kind != first)
    winning_phone, winning_event = contenders[first]
    losing_phone, losing_event = contenders[second]
    key = (winning_event["type"], 1)
    handler = HANDLERS[key]
    meeting = threading.Barrier(2, timeout=10)
    release = threading.Event()

    def retain_winning_apply(ctx, payload):
        handler.apply(ctx, payload)
        if str(ctx.envelope.id) == winning_event["id"]:
            meeting.wait()
            assert release.wait(timeout=10), "The test did not release the winning transaction"

    monkeypatch.setitem(HANDLERS, key, replace(handler, apply=retain_winning_apply))

    def sync_winner():
        try:
            return winning_phone.sync([winning_event])
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=1) as pool:
        job = pool.submit(sync_winner)
        try:
            meeting.wait()
            refused = losing_phone.sync([losing_event])
            assert (refused.status_code, refused.data["code"]) == (429, "sync_in_progress")
            assert not FieldEvent.objects.filter(pk=losing_event["id"]).exists()
        finally:
            release.set()
        winner = job.result(timeout=10)
    assert winner.status_code == 200, winner.data
    monkeypatch.setitem(HANDLERS, key, handler)
    retried = losing_phone.sync([losing_event])
    assert retried.status_code == 200, retried.data
    answers = {first: winner.data["results"][0], second: retried.data["results"][0]}
    assert (answers[first]["status"], answers[first]["code"]) == ("accepted", "accepted")
    return answers


@pytest.mark.parametrize("first", ["change", "close"])
def test_change_and_close_retain_one_consistent_final_use(frame, monkeypatch, first):
    changed = change_event(frame.shift, frame.target)
    closed = close_event(frame.shift.pk, odometer_km=12_050)
    answers = race_then_retry(
        monkeypatch,
        {
            "change": (frame.phone, changed),
            "close": (second_device_of(frame.phone), closed),
        },
        first,
    )

    frame.shift.refresh_from_db()
    assert frame.shift.status == "closed"
    assert str(frame.shift.closed_event_id) == closed["id"]
    uses = list(frame.shift.motorcycle_uses.order_by("sequence"))
    assert not any(use.ended_event_id is None for use in uses)
    assert str(uses[-1].ended_event_id) == closed["id"]
    assert uses[-1].end_km == 12_050
    if first == "change":
        assert (answers["close"]["status"], answers["close"]["code"]) == (
            "accepted",
            "accepted",
        )
        assert len(uses) == 2
        assert str(uses[0].ended_event_id) == changed["id"]
        assert uses[0].end_km == 12_020
        assert (uses[-1].motorcycle_id, uses[-1].start_km) == (frame.target.pk, 5_000)
    else:
        assert (answers["change"]["status"], answers["change"]["code"]) == (
            "rejected",
            "shift_not_open",
        )
        assert len(uses) == 1
        assert uses[0].motorcycle_id == frame.shift.motorcycle_id
        assert not ShiftMotorcycleUse.objects.filter(started_event_id=changed["id"]).exists()


@pytest.mark.parametrize("first", ["change", "open"])
def test_change_and_another_courier_opening_target_leave_one_active_use(
    frame, make_member, monkeypatch, first
):
    opening_phone = make_phone(make_member, frame.shift.organization)
    changed = change_event(frame.shift, frame.target)
    opened = open_event(frame.target.code, payload_odometer_km=5_000, payload_checks=[])
    answers = race_then_retry(
        monkeypatch,
        {"change": (frame.phone, changed), "open": (opening_phone, opened)},
        first,
    )

    second = "open" if first == "change" else "change"
    assert (answers[second]["status"], answers[second]["code"]) == (
        "rejected",
        "motorcycle_in_use",
    )
    active = ShiftMotorcycleUse.objects.get(motorcycle=frame.target, ended_event__isnull=True)
    if first == "change":
        assert active.shift_id == frame.shift.pk
        assert str(active.started_event_id) == changed["id"]
        assert not Shift.objects.filter(opened_event_id=opened["id"]).exists()
    else:
        assert active.shift.courier_id == opening_phone.user.pk
        assert str(active.started_event_id) == opened["id"]
        assert frame.shift.motorcycle_uses.count() == 1
        assert frame.shift.motorcycle_uses.get().ended_event_id is None


@pytest.mark.parametrize("first", ["first-change", "second-change"])
def test_two_changes_of_one_shift_revalidate_the_supplied_source(frame, monkeypatch, first):
    other_target = MotorcycleFactory(organization=frame.shift.organization)
    first_capture = change_event(frame.shift, frame.target)
    second_capture = change_event(frame.shift, other_target)
    contenders = {
        "first-change": (frame.phone, first_capture),
        "second-change": (second_device_of(frame.phone), second_capture),
    }
    answers = race_then_retry(monkeypatch, contenders, first)

    second = "second-change" if first == "first-change" else "first-change"
    assert (answers[second]["status"], answers[second]["code"]) == (
        "rejected",
        "invalid_payload",
    )
    assert answers[second]["params"] == {"fields": {"from_motorcycle_code": ["invalid"]}}
    uses = list(frame.shift.motorcycle_uses.order_by("sequence"))
    assert len(uses) == 2
    assert str(uses[0].ended_event_id) == contenders[first][1]["id"]
    assert str(uses[1].started_event_id) == contenders[first][1]["id"]
    assert uses[1].ended_event_id is None
    assert uses[1].motorcycle_id == (
        frame.target.pk if first == "first-change" else other_target.pk
    )
    assert not ShiftMotorcycleUse.objects.filter(
        started_event_id=contenders[second][1]["id"]
    ).exists()


@pytest.mark.parametrize("first", ["first-change", "second-change"])
def test_two_couriers_changing_to_one_target_leave_only_the_winners_use(
    frame, make_member, monkeypatch, first
):
    other_phone = make_phone(make_member, frame.shift.organization)
    other_shift = ShiftFactory(
        organization=frame.shift.organization,
        courier=other_phone.user,
        device_id=other_phone.device_id,
        opened_at_device=AT - timedelta(hours=2),
    )
    contenders = {
        "first-change": (frame.phone, change_event(frame.shift, frame.target)),
        "second-change": (other_phone, change_event(other_shift, frame.target)),
    }
    answers = race_then_retry(monkeypatch, contenders, first)

    second = "second-change" if first == "first-change" else "first-change"
    assert (answers[second]["status"], answers[second]["code"]) == (
        "rejected",
        "motorcycle_in_use",
    )
    winner_shift, loser_shift = (
        (frame.shift, other_shift) if first == "first-change" else (other_shift, frame.shift)
    )
    active = ShiftMotorcycleUse.objects.get(motorcycle=frame.target, ended_event__isnull=True)
    assert active.shift_id == winner_shift.pk
    assert str(active.started_event_id) == contenders[first][1]["id"]
    assert winner_shift.motorcycle_uses.count() == 2
    assert loser_shift.motorcycle_uses.count() == 1
    assert loser_shift.motorcycle_uses.get().ended_event_id is None


@pytest.mark.parametrize("retained_kind", ["historical", "source", "target"])
def test_change_retains_every_historical_source_and_target_motorcycle_row(frame, retained_kind):
    original = frame.shift.motorcycle
    first_capture = change_event(frame.shift, frame.target)
    first_response = frame.phone.sync([first_capture])
    assert first_response.status_code == 200, first_response.data
    assert first_response.data["results"][0]["status"] == "accepted"
    frame.shift.refresh_from_db()
    target = MotorcycleFactory(organization=frame.shift.organization)
    capture = change_event(frame.shift, target)
    capture["payload"]["from_odometer_km"] = 5_020
    retained = {"historical": original, "source": frame.target, "target": target}[retained_kind]
    meeting = threading.Barrier(2, timeout=10)
    release = threading.Event()

    def retain_motorcycle():
        try:
            with transaction.atomic():
                Motorcycle.objects.select_for_update().get(pk=retained.pk)
                meeting.wait()
                assert release.wait(timeout=10), "The test did not release the motorcycle"
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=1) as pool:
        holder = pool.submit(retain_motorcycle)
        try:
            meeting.wait()
            response = frame.phone.sync([capture])
            assert (response.status_code, response.data["code"]) == (429, "sync_in_progress")
            assert not FieldEvent.objects.filter(pk=capture["id"]).exists()
            assert frame.shift.motorcycle_uses.count() == 2
            assert (
                frame.shift.motorcycle_uses.get(ended_event__isnull=True).motorcycle_id
                == frame.target.pk
            )
        finally:
            release.set()
        holder.result(timeout=10)

    retried = frame.phone.sync([capture])
    assert retried.status_code == 200, retried.data
    assert retried.data["results"][0]["status"] == "accepted"
    assert frame.shift.motorcycle_uses.count() == 3
    assert frame.shift.motorcycle_uses.get(ended_event__isnull=True).motorcycle_id == target.pk
