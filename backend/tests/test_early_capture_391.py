"""#391: a place/check captured before its week's task is due goes to office review."""

from dataclasses import replace
from datetime import UTC, date, datetime, time

import pytest
from django.utils import timezone

from field_sync.models import FieldEvent
from ovitraps.models import Ovitrap, OvitrapReading, PlacementAttempt
from reviews.models import ReviewItem
from scheduling.selectors import capture_due_date
from tests.factories import OrganizationFactory
from tests.ovitrap_support import envelope, ingest, second_courier
from tests.test_task_week_completion_374 import owned_task, schedule_completed, week_field

SUNDAY = date(2026, 2, 1)  # mmwr Sun 1..Sat 7; iso Mon 2..Sun 8 (Sunday 1 is the previous week)
MONDAY = date(2026, 2, 2)
WEDNESDAY = date(2026, 2, 4)
THURSDAY = date(2026, 2, 5)


@pytest.fixture
def clock(monkeypatch):
    """Same clock as #374: 18:00 UTC is noon in America/Mexico_City."""

    def set_day(field, day):
        instant = day if isinstance(day, datetime) else datetime.combine(day, time(18), UTC)
        monkeypatch.setattr(timezone, "now", lambda: instant)
        field.batch = replace(field.batch, sent_at=instant, received_at=instant)
        return instant

    return set_day


def send(field, clock, action, day, **payload):
    sent = envelope(field, f"ovitrap.{action}", device_time=clock(field, day), payload=payload)
    return sent, ingest(field, sent)


def placed(field, clock, day=SUNDAY):
    """A placement with no place task due, so the check under test has its ovitrap."""
    _sent, result = send(field, clock, "place", day)
    assert result.status == "accepted"


@pytest.mark.django_db
@pytest.mark.parametrize("action", ["place", "check"])
@pytest.mark.parametrize(
    ("reason", "reason_code"),
    [({}, None), ({"early_reason_code": "flooded"}, "flooded")],
)
def test_early_capture_goes_to_review_without_effects(clock, action, reason, reason_code):
    field = week_field("mmwr")
    if action == "check":
        placed(field, clock)
    owner = second_courier(field)
    task = owned_task(field, owner, action, THURSDAY)
    sent, result = send(field, clock, action, WEDNESDAY, **reason)
    assert (result.status, result.code, result.params) == (
        "in_review",
        "capture_before_due",
        {"due_date": "2026-02-05", "reason_code": reason_code},
    )
    stored = FieldEvent.objects.get(pk=sent.id)
    assert (stored.status_code, stored.status_params) == (result.code, result.params)
    assert ReviewItem.objects.filter(field_event_id=sent.id).exists()
    model = PlacementAttempt if action == "place" else OvitrapReading
    assert not model.objects.filter(event_id=sent.id).exists()
    assert schedule_completed(field, task) is False


@pytest.mark.django_db
@pytest.mark.parametrize("action", ["place", "check"])
def test_on_day_and_late_captures_are_unaffected_and_old_payloads_pass(clock, action):
    """The default envelope payload is the pre-#391 shape: no early_reason_* keys."""
    field = week_field("iso")
    if action == "check":
        placed(field, clock)
    owner = second_courier(field)
    task = owned_task(field, owner, action, WEDNESDAY)
    _sent, result = send(field, clock, action, WEDNESDAY)
    assert (result.status, result.code) == ("accepted", "accepted")
    assert schedule_completed(field, task) is True


@pytest.mark.django_db
def test_no_task_in_the_capture_week_means_no_review(clock):
    field = week_field("iso")
    owner = second_courier(field)
    owned_task(field, owner, "place", date(2026, 2, 9))  # next iso week
    owned_task(field, owner, "check", THURSDAY)  # another action
    _sent, result = send(field, clock, "place", WEDNESDAY)
    assert result.status == "accepted"


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("due_dates", "expected"),
    [
        ((MONDAY, THURSDAY), None),  # a B33 next-day/replanned task: Monday's is still due
        ((THURSDAY, date(2026, 2, 6)), "2026-02-05"),  # the earliest upcoming one
        ((date(2026, 2, 6),), "2026-02-06"),  # only the replanned date exists
    ],
)
def test_the_earliest_task_of_the_week_decides(clock, due_dates, expected):
    field = week_field("mmwr")
    owner = second_courier(field)
    for due in due_dates:
        owned_task(field, owner, "place", due)
    _sent, result = send(field, clock, "place", WEDNESDAY)
    if expected is None:
        assert result.status == "accepted"
    else:
        assert (result.code, result.params["due_date"]) == ("capture_before_due", expected)


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("convention", "instant", "early"),
    [
        # 05:00 UTC Monday is Sunday 23:00 in Mexico City: before Monday's due date.
        ("mmwr", datetime(2026, 2, 2, 5, 0, tzinfo=UTC), True),
        # Same instant, but Sunday 1 closes the previous iso week: no task, no review.
        ("iso", datetime(2026, 2, 2, 5, 0, tzinfo=UTC), False),
        ("mmwr", datetime(2026, 2, 2, 6, 0, tzinfo=UTC), False),  # Monday 00:00 local: on time
    ],
)
def test_time_zone_and_week_boundary(clock, convention, instant, early):
    field = week_field(convention)
    owner = second_courier(field)
    owned_task(field, owner, "place", MONDAY)
    _sent, result = send(field, clock, "place", instant)
    assert (result.code == "capture_before_due") is early
    assert result.status == ("in_review" if early else "accepted")


@pytest.mark.django_db
def test_replay_is_idempotent(clock):
    field = week_field("mmwr")
    owner = second_courier(field)
    owned_task(field, owner, "place", THURSDAY)
    sent, first = send(field, clock, "place", WEDNESDAY, early_reason_code="damaged")
    owned_task(field, owner, "place", MONDAY)  # a later schedule change never rewrites a result
    again = ingest(field, sent)
    assert (again.status, again.code, again.params) == (first.status, first.code, first.params)
    assert FieldEvent.objects.filter(pk=sent.id).count() == 1
    assert ReviewItem.objects.filter(field_event_id=sent.id).count() == 1


@pytest.mark.django_db
def test_another_organizations_schedule_is_never_read(clock):
    field = week_field("mmwr")
    owned_task(field, second_courier(field), "place", THURSDAY)
    sent = envelope(field, device_time=clock(field, WEDNESDAY))
    own = field.batch.organization
    assert capture_due_date(own, field.point.pk, sent) == THURSDAY
    assert capture_due_date(OrganizationFactory(), field.point.pk, sent) is None


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("reason", "outcome"),
    [
        ({"early_reason_code": "other", "early_reason_note": "Gate locked"}, "capture_before_due"),
        ({"early_reason_code": "other"}, "invalid_payload"),
        ({"early_reason_code": "flooded", "early_reason_note": "x"}, "invalid_payload"),
        ({"early_reason_note": "no code"}, "invalid_payload"),
        ({"early_reason_code": "x" * 65}, "invalid_payload"),
    ],
)
def test_reason_validation(clock, reason, outcome):
    field = week_field("mmwr")
    owned_task(field, second_courier(field), "place", THURSDAY)
    _sent, result = send(field, clock, "place", WEDNESDAY, **reason)
    assert result.code == outcome
    if outcome == "capture_before_due":
        assert result.params["reason_code"] == "other"


@pytest.mark.django_db
def test_unknown_reason_on_an_early_capture_goes_to_review_not_rejection(clock):
    """The snapshot of the envelope may predate the reason list: the reviewer sees no code."""
    field = week_field("mmwr")
    owned_task(field, second_courier(field), "place", THURSDAY)
    _sent, result = send(field, clock, "place", WEDNESDAY, early_reason_code="made-up")
    assert (result.status, result.code) == ("in_review", "capture_before_due")
    assert result.params == {"due_date": "2026-02-05", "reason_code": None}


@pytest.mark.django_db
def test_on_time_capture_ignores_an_unresolvable_reason(clock):
    field = week_field("mmwr")
    _sent, result = send(field, clock, "place", WEDNESDAY, early_reason_code="made-up")
    assert result.status == "accepted"


@pytest.mark.django_db
def test_accepted_review_applies_the_capture_without_completing_the_task_early(clock, make_member):
    """ADR 180 is unchanged: the accepted capture is dated before the due date."""
    from reviews.actions import ReviewDecisionRequest, decide_review
    from tests.review_support import audit_current_membership, reviewer

    field = week_field("mmwr")
    task = owned_task(field, second_courier(field), "place", THURSDAY)
    clock(field, datetime(2026, 2, 4, 12, tzinfo=UTC))
    audit_current_membership(field.membership)
    sent, result = send(field, clock, "place", WEDNESDAY)
    assert result.code == "capture_before_due"
    item = ReviewItem.objects.get(field_event_id=sent.id)
    decide_review(
        reviewer(field.batch.organization, make_member),
        item.pk,
        ReviewDecisionRequest("accept", 0, "The trap had to be placed one day early"),
    )
    assert Ovitrap.objects.filter(event_id=sent.id).exists()
    assert schedule_completed(field, task) is False
