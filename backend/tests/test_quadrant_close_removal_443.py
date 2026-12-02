"""#443: removing ovitraps at quadrant close is a scheduled `remove` task the close waits for."""

from dataclasses import replace
from datetime import timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from field_sync.models import CourierChange
from field_sync.services import bootstrap_bundle
from geography.decisions.closure import readiness
from scheduling.exceptions import SchedulingConflictError
from scheduling.models import ScheduledTask, ScheduleRevision, TaskOwnership
from scheduling.services import ClosureRemovalPlan, plan_closure_removals
from tests.ovitrap_support import CAPTURED, envelope, ingest, make_point, second_courier
from tests.test_geography_decisions_b_33 import field, lifecycle, proposal  # noqa: F401
from tests.test_task_completion_212 import task_changes, void_event

pytestmark = pytest.mark.django_db
DUE = CAPTURED.date() + timedelta(days=1)


@pytest.fixture
def planner(field):  # noqa: F811
    field.profile.permission_codes += ["schedule.manage", "schedule.read"]
    field.profile.save()
    return field


def clone(field, **changes):  # noqa: F811
    return SimpleNamespace(**{**vars(field), **changes})


def plan(field, courier=None, **overrides):  # noqa: F811
    request = ClosureRemovalPlan(
        quadrant_id=field.quadrant.pk,
        courier_id=(courier or field.batch.user).pk,
        due_date=DUE,
        expected_revision=1,
    )
    return plan_closure_removals(field.membership, replace(request, **overrides))


def remove_task(field):  # noqa: F811
    return ScheduledTask.objects.get(action="remove", point=field.point)


def task_row(field):  # noqa: F811
    rows = bootstrap_bundle(field.batch)["assignments"]
    return next(row for row in rows if row.get("action") == "remove")


def test_plan_creates_one_task_per_active_ovitrap_and_replays_without_writes(planner):
    assert ingest(planner, envelope(planner)).status == "accepted"
    other = make_point(planner.quadrant, "P-222")
    other_field = clone(planner, point=other, identity=uuid4())
    assert ingest(other_field, envelope(other_field)).status == "accepted"
    result = plan(planner)
    assert len(result) == 2
    assert ScheduledTask.objects.filter(action="remove").count() == 2
    assert {row["point_id"] for row in result} == {str(planner.point.pk), str(other.pk)}
    revisions = ScheduleRevision.objects.filter(operation="closure_removal_plan").count()
    assert revisions == 1
    assert plan(planner) == result  # replay: same tasks, nothing appended
    assert ScheduledTask.objects.filter(action="remove").count() == 2
    assert TaskOwnership.objects.count() == 2
    assert ScheduleRevision.objects.filter(operation="closure_removal_plan").count() == 1


def test_replanning_with_another_courier_conflicts_and_writes_nothing(planner):
    assert ingest(planner, envelope(planner)).status == "accepted"
    plan(planner)
    other = second_courier(planner)
    with pytest.raises(SchedulingConflictError) as error:
        plan(planner, courier=other.user)
    assert error.value.code == "removal_task_owner_conflict"
    assert TaskOwnership.objects.count() == 1


def test_stale_revision_and_empty_quadrant(planner):
    with pytest.raises(SchedulingConflictError) as error:
        plan(planner, expected_revision=2)
    assert error.value.code == "quadrant_revision_conflict"
    assert plan(planner) == []  # no active ovitrap: nothing to remove


def test_remove_task_reaches_only_its_owner_and_phone_rows_validate(planner):
    assert ingest(planner, envelope(planner)).status == "accepted"
    other = second_courier(planner)
    plan(planner)
    row = task_row(planner)
    assert row["is_completed"] is False
    assert row["code"] == f"{planner.point.code}:remove:{DUE.isoformat()}"
    assert not CourierChange.objects.filter(courier=other.user, kind="assignments").exists()
    assert not [r for r in bootstrap_bundle(other)["assignments"] if r.get("action") == "remove"]


def test_effective_removal_completes_task_in_review_does_not_void_reopens(planner):
    assert ingest(planner, envelope(planner)).status == "accepted"
    plan(planner)
    cursor = bootstrap_bundle(planner.batch)["cursor"]
    final = replace(planner.batch, is_final_upload=True)
    reviewed = clone(planner, batch=final)
    assert ingest(reviewed, lifecycle(reviewed, "remove")).status == "in_review"
    assert task_row(planner)["is_completed"] is False
    assert not [c for c in task_changes(planner.batch, cursor) if c["data"]["is_completed"]]
    removal = lifecycle(planner, "remove")
    assert ingest(planner, removal).status == "accepted"
    assert task_row(planner)["is_completed"] is True
    assert [c["data"]["is_completed"] for c in task_changes(planner.batch, cursor)][-1] is True
    reasons = {b["reason"] for b in readiness(planner.actor, planner.quadrant)["blockers"]}
    assert "removal_unconfirmed" not in reasons
    correction = void_event(planner, removal)
    assert ingest(planner, correction).status == "accepted"
    assert task_row(planner)["is_completed"] is False
    assert [c["data"]["is_completed"] for c in task_changes(planner.batch, cursor)][-1] is False
    reasons = {b["reason"] for b in readiness(planner.actor, planner.quadrant)["blockers"]}
    assert "removal_unconfirmed" in reasons


def test_close_waits_for_unconfirmed_removal_even_without_a_task(planner):
    assert ingest(planner, envelope(planner)).status == "accepted"
    state = readiness(planner.actor, planner.quadrant)
    assert state["can_close"] is False
    row = next(b for b in state["blockers"] if b["reason"] == "removal_unconfirmed")
    assert "task_id" not in row
    plan(planner)
    row = next(
        b
        for b in readiness(planner.actor, planner.quadrant)["blockers"]
        if b["reason"] == "removal_unconfirmed"
    )
    assert row["task_id"] == str(remove_task(planner).pk)
    assert row["task_due_date"] == DUE.isoformat()


def test_every_visible_blocker_has_a_typed_target(planner):
    assert ingest(planner, envelope(planner)).status == "accepted"
    unconfirmed = readiness(planner.actor, planner.quadrant)["blockers"][0]
    assert unconfirmed["target"] == {
        "kind": "point",
        "id": str(planner.point.pk),
        "code": planner.point.code,
    }
    reviewed = clone(planner, batch=replace(planner.batch, is_final_upload=True))
    assert ingest(reviewed, lifecycle(reviewed, "remove")).status == "in_review"
    assert ingest(reviewed, lifecycle(reviewed, "relocate")).status == "in_review"
    assert ingest(planner, lifecycle(planner, "remove")).status == "accepted"
    blockers = readiness(planner.actor, planner.quadrant)["blockers"]
    kinds = {b["reason"]: b["target"]["kind"] for b in blockers}
    assert kinds == {
        "removal_unrecovered": "removal",
        "removal_review_pending": "review_item",
        "relocation_review_pending": "review_item",
    }
    assert all(b["target"]["id"] and b["target"]["code"] for b in blockers)


def test_relocation_blocker_targets_its_proposal(planner):
    source = proposal(planner)
    blocker = next(
        b
        for b in readiness(planner.actor, planner.quadrant)["blockers"]
        if b["reason"] == "relocation_pending"
    )
    assert blocker["target"] == {
        "kind": "relocation",
        "id": str(source.pk),
        "code": source.ovitrap.code,
    }


def test_hidden_blocker_exposes_no_target_or_task(planner):
    assert ingest(planner, envelope(planner)).status == "accepted"
    plan(planner)
    planner.profile.permission_codes.remove("ovitrap.read")
    planner.profile.save()
    hidden = readiness(planner.actor, planner.quadrant)["blockers"]
    assert hidden == [
        {"reason": "removal_unconfirmed", "permission": "field_event.sync", "link": ""}
    ]


def test_endpoint_isolation_and_contract(planner, api_client, make_member):
    from tests.factories import OrganizationFactory

    assert ingest(planner, envelope(planner)).status == "accepted"
    route = f"/api/v1/quadrants/{planner.quadrant.pk}/closure/plan-removals/"
    body = {
        "courier_id": str(planner.batch.user.pk),
        "due_date": DUE.isoformat(),
        "expected_revision": 1,
    }
    denied, _ = make_member(planner.batch.organization, ())
    api_client.force_authenticate(denied)
    assert api_client.post(route, body, format="json").status_code == 403
    foreign, _ = make_member(OrganizationFactory(), ("quadrant.close", "schedule.manage"))
    api_client.force_authenticate(foreign)
    assert api_client.post(route, body, format="json").status_code == 404
    api_client.force_authenticate(planner.batch.user)
    unknown = {**body, "courier_id": str(uuid4())}
    assert api_client.post(route, unknown, format="json").status_code == 404
    assert (
        api_client.post(route, {**body, "expected_revision": 9}, format="json").status_code == 409
    )
    assert (
        api_client.post(route, {**body, "due_date": "1999-01-01"}, format="json").status_code == 400
    )
    assert not ScheduledTask.objects.exists()
    response = api_client.post(route, body, format="json")
    assert response.status_code == 201, response.data
    from ovitraps.models import Ovitrap

    assert [row["ovitrap_code"] for row in response.data["tasks"]] == [Ovitrap.objects.get().code]
    assert api_client.post(route, body, format="json").data == response.data


def test_database_admits_remove_and_still_rejects_unknown_actions(planner):
    organization = planner.batch.organization
    with transaction.atomic():
        ScheduledTask.objects.create(
            organization=organization, point=planner.point, action="remove", due_date=DUE
        )
    with pytest.raises(IntegrityError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO scheduling_scheduledtask (id, organization_id, point_id, action,"
            " due_date, rule_version_ids, created_at) VALUES (%s, %s, %s, 'bogus', %s, '{}', %s)",
            [uuid4(), organization.pk, planner.point.pk, DUE, timezone.now()],
        )
