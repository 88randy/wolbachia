"""Recovery cannot lose the motorcycle subject of a pending close (#389)."""

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from field_sync.models import FieldEvent
from organizations.models import Center
from reviews.inspection import original_source_envelope
from reviews.models import ReviewEffectReceipt, ReviewItem
from reviews.scope import subject_facts, subject_facts_many
from shifts.models import Shift, ShiftMotorcycleUse
from shifts.validation import shift_blockers
from tests.factories import FieldEventFactory, MotorcycleFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import audit_current_membership, reviewer
from tests.shift_support import close_event, make_check_items, open_event
from tests.sync_support import configure_clock_skew, make_phone, second_device_of

pytestmark = pytest.mark.django_db
OPENED_AT = datetime(2026, 11, 30, 8, tzinfo=UTC)
CHANGED_AT = OPENED_AT + timedelta(hours=1)
RECOVERED_AT = CHANGED_AT + timedelta(hours=1)
ORIGINAL_AT = RECOVERED_AT + timedelta(hours=1)
NOW = ORIGINAL_AT + timedelta(hours=1)
END_FIELDS = ["ended_event", "ended_at_device", "end_km"]


def end_use(use, source, km):
    use.ended_event = source
    use.ended_at_device = source.device_time
    use.end_km = km
    use.save(update_fields=END_FIELDS)


@pytest.fixture
def changed_shift(org_a, make_member, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: OPENED_AT - timedelta(minutes=1))
    user, member = grant_fleet_scope(make_member(org_a, ("field_event.sync",)))
    audit_current_membership(member)
    monkeypatch.setattr(timezone, "now", lambda: NOW)
    phone = make_phone(lambda *_args, **_kwargs: (user, member), org_a)
    configure_clock_skew(org_a)
    make_check_items(org_a)
    centers = [
        Center.objects.create(organization=org_a, code=code, name=code) for code in ("C1", "C2")
    ]
    first, second = [MotorcycleFactory(organization=org_a, center=center) for center in centers]
    opening = open_event(first.code, device_time=OPENED_AT.isoformat())
    assert phone.sync([opening]).data["results"][0]["status"] == "accepted"
    shift = Shift.objects.get(pk=opening["shift_id"])
    boundary = FieldEventFactory(
        organization=org_a,
        created_by=user,
        device_id=phone.device_id,
        type="shift.motorcycle_change",
        device_time=CHANGED_AT,
    )
    first_use = shift.motorcycle_uses.get()
    end_use(first_use, boundary, 12_020)
    second_use = ShiftMotorcycleUse.objects.create(
        organization=org_a,
        created_by=user,
        shift=shift,
        motorcycle=second,
        sequence=2,
        started_event=boundary,
        started_at_device=CHANGED_AT,
        start_km=5_000,
        reason_code="flat_tire",
    )
    return SimpleNamespace(
        phone=phone,
        shift=shift,
        first=first,
        second=second,
        first_use=first_use,
        second_use=second_use,
    )


def assert_close_subject(organization, envelope, motorcycle):
    for facts in (
        subject_facts(organization, envelope),
        subject_facts_many(organization, [envelope])[envelope.id],
    ):
        assert facts.resolved
        assert facts.resource_id == motorcycle.pk
        assert facts.contexts == ({"center_id": str(motorcycle.center_id), "quadrant_id": None},)


def test_recovery_preserves_pending_close_subject_and_allows_terminal_void(
    changed_shift, make_member
):
    frame = changed_shift
    original = close_event(frame.shift.pk, 5_020, device_time=ORIGINAL_AT.isoformat())
    pending = frame.phone.sync([original], sent_at=ORIGINAL_AT.isoformat())
    assert pending.data["results"][0]["status"] == "in_review"
    item = ReviewItem.objects.get(field_event_id=original["id"])
    source = item.field_event
    assert source.status_code == "clock_skew"
    envelope = original_source_envelope(source)
    assert_close_subject(frame.shift.organization, envelope, frame.second)

    recovery = close_event(frame.shift.pk, 5_030, device_time=RECOVERED_AT.isoformat())
    assert second_device_of(frame.phone).sync([recovery]).data["results"][0]["status"] == "accepted"
    frame.shift.refresh_from_db()
    assert_close_subject(frame.shift.organization, envelope, frame.second)
    assert "unresolved_shift_review" in shift_blockers(frame.shift)

    client = APIClient()
    client.force_authenticate(reviewer(frame.shift.organization, make_member).user)
    discarded = client.post(
        f"/api/v1/review-items/{item.pk}/void/",
        {"expected_revision": 0, "reason": "The recovery close already ended this shift"},
        format="json",
    )
    assert discarded.status_code == 201, discarded.data
    assert discarded.data["is_terminal"] is True
    assert discarded.data["decision_state"] == "voided"
    assert not {"unresolved_shift_review", "shift_scope_unavailable"} & set(
        shift_blockers(frame.shift)
    )
    assert not ReviewEffectReceipt.objects.filter(source_event=source).exists()
    source.refresh_from_db()
    assert source.status == "in_review"
    assert source.status_code == "clock_skew"
    assert source.device_time == ORIGINAL_AT
    assert source.payload == original["payload"]
    assert source.voided_at is None
    frame.shift.refresh_from_db()
    frame.second_use.refresh_from_db()
    assert frame.shift.status == "closed"
    assert str(frame.shift.closed_event_id) == recovery["id"]
    assert frame.shift.closed_at_device == RECOVERED_AT
    assert frame.shift.odometer_close_km == 5_030
    assert frame.second_use.ended_event_id == frame.shift.closed_event_id
    assert frame.second_use.ended_at_device == RECOVERED_AT
    assert frame.second_use.end_km == 5_030
    assert frame.shift.motorcycle_id == frame.first.pk
    assert FieldEvent.objects.get(pk=frame.shift.closed_event_id).status == "accepted"


@pytest.mark.parametrize("reader", ["single", "batch"])
def test_close_inside_a_previous_use_keeps_its_subject_after_returning_to_first_motorcycle(
    changed_shift, reader
):
    frame = changed_shift
    boundary = FieldEventFactory(
        organization=frame.shift.organization,
        created_by=frame.shift.courier,
        device=frame.shift.device,
        type="shift.motorcycle_change",
        device_time=RECOVERED_AT,
    )
    end_use(frame.second_use, boundary, 5_020)
    ShiftMotorcycleUse.objects.create(
        organization=frame.shift.organization,
        created_by=frame.shift.courier,
        shift=frame.shift,
        motorcycle=frame.first,
        sequence=3,
        started_event=boundary,
        started_at_device=RECOVERED_AT,
        start_km=12_020,
        reason_code="other",
    )
    closing = close_event(frame.shift.pk, 12_040, device_time=ORIGINAL_AT.isoformat())
    assert frame.phone.sync([closing]).data["results"][0]["status"] == "accepted"
    source = FieldEvent.objects.get(pk=closing["id"])
    envelope = replace(
        original_source_envelope(source), device_time=CHANGED_AT + timedelta(minutes=30)
    )
    facts = (
        subject_facts(frame.shift.organization, envelope)
        if reader == "single"
        else subject_facts_many(frame.shift.organization, [envelope])[envelope.id]
    )

    assert facts.resolved
    assert facts.resource_id == frame.second.pk
    assert facts.contexts == ({"center_id": str(frame.second.center_id), "quadrant_id": None},)
