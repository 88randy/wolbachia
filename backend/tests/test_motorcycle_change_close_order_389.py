"""A close and reviewed use endings cannot cross a motorcycle-use boundary (#389)."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.utils import timezone

from catalogs.seeds import seed_default_catalogs
from reviews.actions import ReviewDecisionRequest, decide_review
from reviews.exceptions import ReviewBlockedError
from reviews.models import ReviewDecision, ReviewEffectReceipt, ReviewItem
from shifts.models import ShiftMotorcycleUse
from tests.factories import MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import audit_current_membership, reviewer
from tests.shift_support import close_event
from tests.sync_support import make_phone, second_device_of
from tests.test_motorcycle_change_concurrency_389 import change_event, race_then_retry

pytestmark = pytest.mark.django_db(transaction=True)
AT = datetime(2026, 11, 30, 18, tzinfo=UTC)


@pytest.fixture
def frame(org_a, make_member, monkeypatch, settings):
    monkeypatch.setattr(timezone, "now", lambda: AT - timedelta(hours=3))
    user, member = grant_fleet_scope(make_member(org_a, ("field_event.sync", "field.upload")))
    audit_current_membership(member)
    monkeypatch.setattr(timezone, "now", lambda: AT)
    settings.SYNC_LOCK_TIMEOUT_MS = 50
    seed_default_catalogs(org_a)
    phone = make_phone(lambda *_args, **_kwargs: (user, member), org_a)
    shift = ShiftFactory(
        organization=org_a,
        courier=phone.user,
        device_id=phone.device_id,
        opened_at_device=AT - timedelta(hours=2),
    )
    return SimpleNamespace(phone=phone, shift=shift, target=MotorcycleFactory(organization=org_a))


@pytest.mark.parametrize("first", ["change", "close"])
def test_close_captured_before_change_never_ends_the_later_use(frame, monkeypatch, first):
    changed = change_event(frame.shift, frame.target)
    closed_at = AT - timedelta(minutes=1)
    closed = close_event(frame.shift.pk, odometer_km=12_050, device_time=closed_at.isoformat())

    answers = race_then_retry(
        monkeypatch,
        {"change": (frame.phone, changed), "close": (second_device_of(frame.phone), closed)},
        first,
    )

    frame.shift.refresh_from_db()
    uses = list(frame.shift.motorcycle_uses.order_by("sequence"))
    if first == "change":
        assert (answers["close"]["status"], answers["close"]["code"]) == (
            "rejected",
            "invalid_payload",
        )
        assert answers["close"]["params"] == {"fields": {"device_time": ["invalid"]}}
        assert (frame.shift.status, frame.shift.closed_event_id) == ("open", None)
        assert len(uses) == 2
        assert (uses[0].ended_at_device, uses[0].end_km) == (AT, 12_020)
        assert (uses[1].motorcycle_id, uses[1].start_km) == (frame.target.pk, 5_000)
        assert (uses[1].ended_event_id, uses[1].ended_at_device, uses[1].end_km) == (
            None,
            None,
            None,
        )
    else:
        assert (answers["change"]["status"], answers["change"]["code"]) == (
            "rejected",
            "shift_not_open",
        )
        assert (frame.shift.status, frame.shift.closed_at_device) == ("closed", closed_at)
        assert len(uses) == 1
        assert (uses[0].ended_at_device, uses[0].end_km) == (closed_at, 12_050)
        assert not ShiftMotorcycleUse.objects.filter(started_event_id=changed["id"]).exists()


@pytest.mark.parametrize("kind", ["change", "severe_change", "close"])
def test_review_cannot_end_a_use_below_its_start_km(frame, make_member, kind):
    if kind != "close":
        capture = change_event(frame.shift, frame.target)
        capture["payload"]["from_odometer_km"] = 11_999
        if kind == "severe_change":
            capture["payload"]["to_checks"] = [{"item": "tires", "result": "severe"}]
    else:
        capture = close_event(frame.shift.pk, odometer_km=11_999)
    response = frame.phone.sync([capture])
    assert response.status_code == 200, response.data
    assert (response.data["results"][0]["status"], response.data["results"][0]["code"]) == (
        "in_review",
        "severe_check" if kind == "severe_change" else "odometer_decreased",
    )
    item = ReviewItem.objects.get(field_event_id=capture["id"])

    with pytest.raises(ReviewBlockedError) as blocked:
        decide_review(
            reviewer(frame.phone.organization, make_member),
            item.pk,
            ReviewDecisionRequest("accept", 0, "Verify the original odometer capture", []),
        )

    assert [item["reason"] for item in blocked.value.blocked_by] == ["invalid_payload"]
    frame.shift.refresh_from_db()
    assert frame.shift.status == "open"
    assert frame.shift.motorcycle_uses.count() == 1
    use = frame.shift.motorcycle_uses.get()
    assert (use.ended_event_id, use.ended_at_device, use.end_km) == (None, None, None)
    assert not ReviewEffectReceipt.objects.filter(source_event=item.field_event).exists()
    assert not ReviewDecision.objects.filter(review_item=item).exists()


def test_close_cannot_end_the_first_use_before_it_started(frame):
    capture = close_event(
        frame.shift.pk,
        device_time=(frame.shift.opened_at_device - timedelta(seconds=1)).isoformat(),
    )

    response = frame.phone.sync([capture])

    assert response.status_code == 200, response.data
    result = response.data["results"][0]
    assert (result["status"], result["code"]) == ("rejected", "invalid_payload")
    assert result["params"] == {"fields": {"device_time": ["invalid"]}}
    frame.shift.refresh_from_db()
    assert frame.shift.status == "open"
    assert frame.shift.motorcycle_uses.get().ended_event_id is None
