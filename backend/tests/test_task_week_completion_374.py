"""#374: a capture completes its point/action task from the due date to the end of its epi week."""

from dataclasses import replace
from datetime import UTC, date, datetime, time

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from field_sync.models import FieldEvent
from field_sync.services import bootstrap_bundle
from scheduling.exceptions import SchedulingConflictError
from scheduling.models import ScheduledTask, TaskOwnership
from scheduling.permissions import SCHEDULE_MANAGE, SCHEDULE_READ
from scheduling.selectors import completion_task_rows, filtered_tasks
from scheduling.services import PendingReassignment, reassign_pending
from tests.ovitrap_support import envelope, ingest, second_courier, setup_field
from tests.test_task_completion_212 import task_changes, void_event

MONDAY = date(2026, 2, 2)  # inside the same mmwr (Sun 1..Sat 7) and iso (Mon 2..Sun 8) week


@pytest.fixture
def clock(monkeypatch):
    def set_day(field, day):
        # 18:00 UTC is noon in America/Mexico_City: the local date is `day` itself.
        instant = datetime.combine(day, time(18), UTC)
        monkeypatch.setattr(timezone, "now", lambda: instant)
        field.batch = replace(field.batch, sent_at=instant, received_at=instant)
        return instant

    return set_day


def week_field(convention):
    field = setup_field()
    field.profile.permission_codes += ["field.bootstrap", SCHEDULE_READ, SCHEDULE_MANAGE]
    field.profile.save(update_fields=["permission_codes"])
    organization = field.batch.organization
    organization.epi_week = convention
    organization.save(update_fields=["epi_week"])
    return field


def owned_task(field, owner, action, due):
    task = ScheduledTask.objects.create(
        organization=field.batch.organization, point=field.point, action=action, due_date=due
    )
    TaskOwnership.objects.create(
        organization=field.batch.organization, task=task, courier=owner.user, revision=1
    )
    return task


def schedule_completed(field, task):
    rows = filtered_tasks(field.membership, {"week": task.due_date})
    return next(row for row in rows if row.pk == task.pk).is_completed


def bootstrap_completed(owner, task):
    rows = bootstrap_bundle(owner)["assignments"]
    return next(row for row in rows if row["id"] == str(task.pk))["is_completed"]


def capture(field, clock, action, day):
    sent = envelope(field, f"ovitrap.{action}", device_time=clock(field, day))
    assert ingest(field, sent).status == "accepted"
    return sent


@pytest.mark.django_db
@pytest.mark.parametrize("convention", ["mmwr", "iso"])
@pytest.mark.parametrize("action", ["place", "check"])
def test_later_capture_in_the_week_completes_and_void_reopens(clock, convention, action):
    field = week_field(convention)
    if action == "check":
        capture(field, clock, "place", MONDAY)
    owner = second_courier(field)
    task = owned_task(field, owner, action, MONDAY)
    clock(field, MONDAY)
    before = bootstrap_bundle(owner)
    sent = capture(field, clock, action, date(2026, 2, 4))  # due + 2 days
    assert ingest(field, sent).status == "accepted"  # replay appends nothing
    delivered = task_changes(owner, before["cursor"])
    assert [(row["resource_id"], row["data"]["is_completed"]) for row in delivered] == [
        (str(task.pk), True)
    ]
    assert schedule_completed(field, task) is True
    assert bootstrap_completed(owner, task) is True
    with pytest.raises(SchedulingConflictError) as blocked:
        reassign_pending(
            field.membership, PendingReassignment((task.pk,), field.membership.user_id, 0)
        )
    assert blocked.value.code == "task_completed"

    clock(field, date(2026, 2, 5))
    assert ingest(field, void_event(field, sent)).status == "accepted"
    assert [row["data"]["is_completed"] for row in task_changes(owner, before["cursor"])] == [
        True,
        False,
    ]
    assert schedule_completed(field, task) is False
    assert bootstrap_completed(owner, task) is False


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("convention", "day", "completes"),
    [
        ("mmwr", date(2026, 2, 7), True),  # Saturday: last mmwr day
        ("mmwr", date(2026, 2, 8), False),  # Sunday: next mmwr week
        ("mmwr", date(2026, 2, 1), False),  # same mmwr week, before the due date
        ("iso", date(2026, 2, 8), True),  # Sunday: last iso day
        ("iso", date(2026, 2, 9), False),  # Monday: next iso week
        ("iso", date(2026, 2, 1), False),  # before the due date (previous iso week)
    ],
)
def test_week_boundaries_follow_the_organization_convention(clock, convention, day, completes):
    field = week_field(convention)
    owner = second_courier(field)
    task = owned_task(field, owner, "place", MONDAY)
    clock(field, MONDAY)
    before = bootstrap_bundle(owner)
    capture(field, clock, "place", day)
    delivered = task_changes(owner, before["cursor"])
    assert [row["data"]["is_completed"] for row in delivered] == ([True] if completes else [])
    assert schedule_completed(field, task) is completes
    assert bootstrap_completed(owner, task) is completes


@pytest.mark.django_db
@pytest.mark.parametrize("convention", ["mmwr", "iso"])
def test_capture_completes_only_the_latest_task_due_on_or_before_it(clock, convention):
    field = week_field(convention)
    owner = second_courier(field)
    monday = owned_task(field, owner, "place", MONDAY)
    wednesday = owned_task(field, owner, "place", date(2026, 2, 4))
    clock(field, MONDAY)
    before = bootstrap_bundle(owner)
    sent = capture(field, clock, "place", date(2026, 2, 5))
    delivered = task_changes(owner, before["cursor"])
    assert [(row["resource_id"], row["data"]["is_completed"]) for row in delivered] == [
        (str(wednesday.pk), True)
    ]
    assert (schedule_completed(field, monday), schedule_completed(field, wednesday)) == (
        False,
        True,
    )
    stored = FieldEvent.objects.get(pk=sent.id)
    on_due_date = replace(sent, device_time=datetime.combine(date(2026, 2, 4), time(18), UTC))
    with CaptureQueriesContext(connection) as later:
        assert [row["id"] for row in completion_task_rows(field.point, stored)] == [
            str(wednesday.pk)
        ]
    with CaptureQueriesContext(connection) as exact:
        completion_task_rows(field.point, on_due_date)
    assert len(later.captured_queries) == len(exact.captured_queries)
