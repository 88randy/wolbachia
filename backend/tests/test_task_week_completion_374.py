"""#374: a capture completes its point/action task from the due date to the end of its epi week."""

from dataclasses import replace
from datetime import UTC, date, datetime, time
from types import SimpleNamespace

import pytest
from django.db import transaction
from django.utils import timezone

from field_sync import producers
from field_sync.exceptions import InvalidCursorError
from field_sync.models import FieldEvent
from field_sync.services import FanoutScope, bootstrap_bundle, fanout_courier_changes
from geography.decisions.tasks import publish_new_task
from ovitraps.permissions import RELOCATION_DECIDE
from scheduling.exceptions import SchedulingConflictError
from scheduling.models import ScheduledTask, TaskOwnership
from scheduling.permissions import SCHEDULE_MANAGE, SCHEDULE_READ
from scheduling.selectors import completion_task_rows, filtered_tasks
from scheduling.services import PendingReassignment, reassign_pending
from tests.ovitrap_support import envelope, ingest, second_courier, setup_field
from tests.test_ovitraps_lifecycle_b_15 import lifecycle
from tests.test_task_completion_212 import task_changes, void_event

MONDAY = date(2026, 2, 2)  # inside the same mmwr (Sun 1..Sat 7) and iso (Mon 2..Sun 8) week


@pytest.fixture
def clock(monkeypatch):
    def set_day(field, day):
        # 18:00 UTC is noon in America/Mexico_City: the local date is `day` itself.
        instant = day if isinstance(day, datetime) else datetime.combine(day, time(18), UTC)
        monkeypatch.setattr(timezone, "now", lambda: instant)
        field.batch = replace(field.batch, sent_at=instant, received_at=instant)
        return instant

    return set_day


def week_field(convention):
    field = setup_field()
    field.profile.permission_codes += [
        "field.bootstrap",
        SCHEDULE_READ,
        SCHEDULE_MANAGE,
        RELOCATION_DECIDE,
    ]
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
    ("convention", "day", "completes", "published"),
    [
        ("mmwr", date(2026, 2, 7), True, True),  # Saturday: last mmwr day
        ("mmwr", date(2026, 2, 8), False, False),  # Sunday: next mmwr week
        # Same mmwr week before the due date is capture_before_due review (#391): see that suite.
        ("iso", date(2026, 2, 8), True, True),  # Sunday: last iso day
        ("iso", date(2026, 2, 9), False, False),  # Monday: next iso week
        ("iso", date(2026, 2, 1), False, False),  # before the due date (previous iso week)
    ],
)
def test_week_boundaries_follow_the_organization_convention(
    clock, convention, day, completes, published
):
    field = week_field(convention)
    owner = second_courier(field)
    task = owned_task(field, owner, "place", MONDAY)
    clock(field, MONDAY)
    before = bootstrap_bundle(owner)
    capture(field, clock, "place", day)
    # The capture's epi week group is republished, so a same-week task shows its stored state.
    assert completion_by_task(task_changes(owner, before["cursor"])) == (
        {str(task.pk): completes} if published else {}
    )
    assert schedule_completed(field, task) is completes
    assert bootstrap_completed(owner, task) is completes


@pytest.mark.django_db
@pytest.mark.parametrize("convention", ["mmwr", "iso"])
@pytest.mark.parametrize(
    ("capture_day", "completed"),
    [(date(2026, 2, 3), "monday"), (date(2026, 2, 5), "wednesday")],  # Tue -> Mon, Thu -> Wed
)
def test_capture_completes_only_the_latest_task_due_on_or_before_it(
    clock, convention, capture_day, completed
):
    field = week_field(convention)
    owner = second_courier(field)
    tasks = {
        "monday": owned_task(field, owner, "place", MONDAY),
        "wednesday": owned_task(field, owner, "place", date(2026, 2, 4)),
    }
    clock(field, MONDAY)
    before = bootstrap_bundle(owner)
    capture(field, clock, "place", capture_day)
    # The whole point/action week is published, with the capture on exactly one task.
    assert completion_by_task(task_changes(owner, before["cursor"])) == {
        str(task.pk): name == completed for name, task in tasks.items()
    }
    assert {name: schedule_completed(field, task) for name, task in tasks.items()} == {
        name: name == completed for name in tasks
    }


def completion_by_task(rows):
    return {row["resource_id"]: row["data"]["is_completed"] for row in rows}


def publish_created(field, task):
    """The B33 publisher, inside its own fan-out transaction."""
    quadrant = field.point.block.quadrant
    scope = FanoutScope(field.batch.organization, quadrant.center_id, quadrant.pk)
    with transaction.atomic(), fanout_courier_changes(scope) as emit:
        publish_new_task(SimpleNamespace(task=task), field.membership, emit)


@pytest.mark.django_db
@pytest.mark.parametrize("convention", ["mmwr", "iso"])
def test_a_task_created_after_a_capture_republishes_the_task_it_displaces(clock, convention):
    field = week_field(convention)
    capture(field, clock, "place", MONDAY)
    owner = second_courier(field)
    monday = owned_task(field, owner, "check", MONDAY)
    clock(field, MONDAY)
    cursor = bootstrap_bundle(owner)["cursor"]
    sent = capture(field, clock, "check", date(2026, 2, 4))  # Wednesday
    assert completion_by_task(task_changes(owner, cursor)) == {str(monday.pk): True}

    wednesday = owned_task(field, owner, "check", date(2026, 2, 4))
    publish_created(field, wednesday)
    # The Wednesday task takes the capture; Monday must not stay completed on the phone.
    assert completion_by_task(task_changes(owner, cursor)) == {
        str(monday.pk): False,
        str(wednesday.pk): True,
    }
    assert (schedule_completed(field, monday), schedule_completed(field, wednesday)) == (
        False,
        True,
    )
    assert (bootstrap_completed(owner, monday), bootstrap_completed(owner, wednesday)) == (
        False,
        True,
    )

    clock(field, date(2026, 2, 5))
    assert ingest(field, void_event(field, sent)).status == "accepted"
    assert completion_by_task(task_changes(owner, cursor)) == {
        str(monday.pk): False,
        str(wednesday.pk): False,
    }
    assert (schedule_completed(field, monday), schedule_completed(field, wednesday)) == (
        False,
        False,
    )


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("convention", "instant", "completes"),
    [
        ("mmwr", datetime(2026, 2, 8, 5, 30, tzinfo=UTC), True),  # Sat 23:30 local, UTC is Sunday
        ("mmwr", datetime(2026, 2, 8, 6, 0, tzinfo=UTC), False),  # Sun 00:00 local
        ("iso", datetime(2026, 2, 9, 5, 30, tzinfo=UTC), True),  # Sun 23:30 local, UTC is Monday
        ("iso", datetime(2026, 2, 9, 6, 0, tzinfo=UTC), False),  # Mon 00:00 local
    ],
)
def test_week_boundary_is_the_organization_local_midnight(clock, convention, instant, completes):
    field = week_field(convention)
    owner = second_courier(field)
    task = owned_task(field, owner, "place", MONDAY)
    clock(field, MONDAY)
    before = bootstrap_bundle(owner)
    capture(field, clock, "place", instant)
    assert completion_by_task(task_changes(owner, before["cursor"])) == (
        {str(task.pk): True} if completes else {}
    )
    assert schedule_completed(field, task) is completes


@pytest.mark.django_db
def test_completion_projection_adds_one_rule_read_per_group_task(clock, django_assert_num_queries):
    """Master's single-task call costs 3 (organization, tasks, rules); task_rows reads the
    daily target once per row, so a week group of at most 7 tasks adds one query per extra task."""
    field = week_field("mmwr")
    owner = second_courier(field)
    owned_task(field, owner, "place", MONDAY)
    sent = capture(field, clock, "place", date(2026, 2, 2))
    stored = FieldEvent.objects.get(pk=sent.id)
    point = type(field.point).objects.get(pk=field.point.pk)
    with django_assert_num_queries(3):
        assert len(completion_task_rows(point, stored)) == 1
    owned_task(field, owner, "place", date(2026, 2, 4))
    point = type(field.point).objects.get(pk=field.point.pk)
    with django_assert_num_queries(4):
        assert len(completion_task_rows(point, stored)) == 2


@pytest.mark.django_db
@pytest.mark.parametrize("previous_version", [4, 6])
def test_a_phone_holding_the_previous_assignments_projection_must_bootstrap_again(
    monkeypatch, previous_version
):
    """Old exact-date completion and pre-release-point cursors require the current projection."""
    field = week_field("mmwr")
    owner = second_courier(field)
    current = producers.PRODUCERS["assignments"]
    assert current.schema_version == 7
    previous = replace(current, schema_version=previous_version)
    with monkeypatch.context() as old_server:
        old_server.setitem(producers.PRODUCERS, "assignments", previous)
        cursor = bootstrap_bundle(owner)["cursor"]
    with pytest.raises(InvalidCursorError):
        task_changes(owner, cursor)
    assert task_changes(owner, bootstrap_bundle(owner)["cursor"]) == []


@pytest.mark.django_db
@pytest.mark.parametrize("convention", ["mmwr", "iso"])
def test_a_replacement_is_not_a_placement_for_the_weekly_task(clock, convention):
    """#379: ovitrap.replace creates an Ovitrap but publishes no assignments delta."""
    field = week_field(convention)
    owner = second_courier(field)
    task = owned_task(field, owner, "place", MONDAY)
    clock(field, MONDAY)
    cursor = bootstrap_bundle(owner)["cursor"]
    assert bootstrap_completed(owner, task) is False
    capture(field, clock, "place", date(2026, 1, 30))  # offline placement before the due date
    assert task_changes(owner, cursor) == []
    sent = lifecycle(field, "replace", device_time=clock(field, date(2026, 2, 5)))
    assert ingest(field, sent).status == "accepted"
    assert task_changes(owner, cursor) == []
    assert schedule_completed(field, task) is False
    assert bootstrap_completed(owner, task) is False
