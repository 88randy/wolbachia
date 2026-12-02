"""#441: releases are planned and captured on release points, never on sampling points."""

from datetime import timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.db import IntegrityError, transaction
from django.http import Http404

from field_sync.producers import ProducerContext
from geography.models import Quadrant, ReleasePointVersion
from organizations.models import Center, all_scope
from organizations.scope import EffectiveScope
from organizations.selectors import filter_by_scope
from releases.capture_projections import prepare_release_capture
from releases.exceptions import ReleaseConflictError
from releases.models import ReleaseSchedule
from releases.planning import schedule_release
from scheduling.courier_feed import AssignmentProducerSerializer, build
from scheduling.models import ScheduledTask, TaskOwnership
from tests.releases_support import make_release_point, release_setup

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture
def context(org_a, make_member, monkeypatch, settings, tmp_path):
    return release_setup(org_a, make_member, monkeypatch, settings, tmp_path)


def values(context, **changes):
    return {
        "release_point_id": context.release_point.pk,
        "courier_id": context.phone.user.pk,
        "due_date": context.task["due_date"] + timedelta(days=1),
        "expected_revision": 1,
        **changes,
    }


def producer(context, permission="field.bootstrap"):
    grants = ((frozenset({"field.bootstrap", "field_event.sync"}), all_scope()),)
    return ProducerContext(
        context.organization,
        context.phone.user,
        EffectiveScope(grants),
        context.clock["now"],
        permission,
    )


def test_planning_binds_the_task_to_the_release_point_and_pins_its_version(context):
    task = ScheduledTask.objects.get(pk=context.task["task_id"])
    assert context.task["release_point_id"] == context.release_point.pk
    assert task.release_point_id == context.release_point.pk
    assert task.point_id is None
    assert task.release_point_version == context.release_point.versions.get()
    assert task.code == "R116-RP:release:" + task.due_date.isoformat()
    assert ReleaseSchedule.objects.get(task=task).permit_version == context.permit_version


def test_planning_replay_is_idempotent_and_another_courier_conflicts(context, make_member):
    again = schedule_release(
        context.actor,
        context.permit.pk,
        {**values(context, due_date=context.task["due_date"])},
    )
    assert again["task_id"] == context.task["task_id"]
    assert ScheduledTask.objects.filter(action="release").count() == 1
    other, _member = make_member(context.organization, ("field.bootstrap", "field_event.sync"))
    with pytest.raises((Http404, ReleaseConflictError)):
        schedule_release(
            context.actor,
            context.permit.pk,
            values(context, due_date=context.task["due_date"], courier_id=other.pk),
        )


def test_a_sampling_point_id_is_not_a_release_point(context):
    with pytest.raises(Http404):
        schedule_release(
            context.actor, context.permit.pk, values(context, release_point_id=context.point.pk)
        )
    with pytest.raises(Http404):
        schedule_release(
            context.actor, context.permit.pk, values(context, release_point_id=uuid4())
        )


def test_a_release_point_outside_the_permit_geometry_is_blocked(context):
    outside = make_release_point(context.quadrant, context.actor, "R441-OUT", [10.0, 10.0])
    with pytest.raises(ReleaseConflictError) as refused:
        schedule_release(
            context.actor, context.permit.pk, values(context, release_point_id=outside.pk)
        )
    assert refused.value.blocked_by[0]["reason"] == "release_schedule_blocked"


def test_a_release_point_of_another_quadrant_or_organization_is_not_found(
    context, org_b, make_member
):
    from geography.models import Quadrant
    from organizations.models import Center

    user, _member = make_member(org_b)
    center = Center.objects.create(organization=org_b, created_by=user, code="F441", name="Foreign")
    quadrant = Quadrant.objects.create(
        organization=org_b, created_by=user, center=center, code="FQ441"
    )
    foreign = make_release_point(
        quadrant, type("A", (), {"organization": org_b, "user": user}), "R441-F"
    )
    with pytest.raises(Http404):
        schedule_release(
            context.actor, context.permit.pk, values(context, release_point_id=foreign.pk)
        )


def test_capture_and_assignments_carry_the_pinned_release_point_location(context):
    moved = ReleasePointVersion.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        point=context.release_point,
        location=[-99.05, 19.05],
        version=2,
        effective_from=context.clock["now"],
    )
    assert moved.version == 2
    captured = prepare_release_capture(producer(context)).release_capture_payloads[
        str(context.permit.pk)
    ]["tasks"]
    assert len(captured) == 1
    assert captured[0]["release_point_id"] == str(context.release_point.pk)
    assert captured[0]["release_point_code"] == "R116-RP"
    assert captured[0]["location"] == [-99.0, 19.0]
    assert "point_id" not in captured[0]

    rows = [row for row in build(producer(context, "field_event.sync")) if row["kind"] == "task"]
    assert len(rows) == 1
    row = rows[0]
    assert row["point"] is None
    assert row["release_point_id"] == str(context.release_point.pk)
    assert row["location"] == [-99.0, 19.0]
    assert row["quadrant_id"] == str(context.quadrant.pk)
    serializer = AssignmentProducerSerializer(data=row)
    assert serializer.is_valid(), serializer.errors


def test_a_task_needs_a_sampling_point_or_a_release_point(context):
    version = context.release_point.versions.get()
    common = {
        "organization": context.organization,
        "created_by": context.actor.user,
        "due_date": context.task["due_date"] + timedelta(days=3),
    }
    bad = [
        {"action": "release", "point": context.point, "release_point": context.release_point},
        {"action": "release", "release_point": context.release_point},  # no pinned version
        {
            "action": "place",
            "release_point": context.release_point,
            "release_point_version": version,
        },
        {"action": "release"},
    ]
    for fields in bad:
        with pytest.raises(IntegrityError), transaction.atomic():
            ScheduledTask.objects.create(**common, **fields)
    # A legacy release task on a sampling point stays valid and readable.
    legacy = ScheduledTask.objects.create(**common, action="release", point=context.point)
    assert legacy.code.startswith(context.point.code)
    assert legacy.quadrant.pk == context.quadrant.pk


@pytest.fixture
def foreign_release_point(org_b, make_member):
    user, _member = make_member(org_b)
    center = Center.objects.create(organization=org_b, created_by=user, code="F447", name="Foreign")
    quadrant = Quadrant.objects.create(
        organization=org_b, created_by=user, center=center, code="FQ447"
    )
    return make_release_point(
        quadrant,
        SimpleNamespace(organization=org_b, user=user),
        "R447-F",
        [-100.25, 20.25],
    )


@pytest.mark.parametrize("foreign_organization", [False, True])
def test_release_task_rejects_a_version_outside_its_exact_release_point(
    context, foreign_release_point, foreign_organization
):
    other = (
        foreign_release_point
        if foreign_organization
        else make_release_point(context.quadrant, context.actor, "R447-OTHER")
    )
    with pytest.raises(IntegrityError), transaction.atomic():
        ScheduledTask.objects.create(
            organization=context.organization,
            created_by=context.actor.user,
            action="release",
            release_point=context.release_point,
            release_point_version=other.versions.get(),
            due_date=context.task["due_date"] + timedelta(days=2),
        )


def test_release_schedule_cannot_publish_foreign_version_coordinates(
    context, foreign_release_point
):
    invalid_task_id = uuid4()
    with pytest.raises(IntegrityError), transaction.atomic():  # noqa: PT012 -- deferred FK checks at commit
        task = ScheduledTask.objects.create(
            id=invalid_task_id,
            organization=context.organization,
            created_by=context.actor.user,
            action="release",
            release_point=context.release_point,
            release_point_version=foreign_release_point.versions.get(),
            due_date=context.task["due_date"] + timedelta(days=2),
        )
        ReleaseSchedule.objects.create(
            organization=context.organization,
            created_by=context.actor.user,
            task=task,
            permit_version=context.permit_version,
        )
        TaskOwnership.objects.create(
            organization=context.organization,
            created_by=context.actor.user,
            task=task,
            courier=context.phone.user,
            revision=1,
        )

    assignments = [
        row for row in build(producer(context, "field_event.sync")) if row["kind"] == "task"
    ]
    assert all(row["id"] != str(invalid_task_id) for row in assignments)
    assert [row["location"] for row in assignments] == [[-99.0, 19.0]]


def test_release_point_version_rejects_a_foreign_point(context, foreign_release_point):
    with pytest.raises(IntegrityError), transaction.atomic():
        ReleasePointVersion.objects.create(
            organization=context.organization,
            created_by=context.actor.user,
            point=foreign_release_point,
            location=[-100.25, 20.25],
            version=2,
            effective_from=context.clock["now"],
        )


def test_release_tasks_follow_the_quadrant_scope_of_the_reader(context):
    def visible(quadrants):
        scope = EffectiveScope(
            (
                (
                    frozenset({"schedule.manage"}),
                    {
                        "centers": {"mode": "all", "ids": []},
                        "quadrants": {"mode": "selected", "ids": quadrants},
                    },
                ),
            )
        )
        tasks = ScheduledTask.objects.filter(pk=context.task["task_id"])
        return filter_by_scope(tasks, scope, "schedule.manage").exists()

    assert visible([str(context.quadrant.pk)])
    assert not visible([str(uuid4())])
    assert not visible([])


def test_legacy_release_tasks_are_never_published_to_phones(context):
    legacy = ScheduledTask.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        action="release",
        point=context.point,
        due_date=context.task["due_date"] + timedelta(days=4),
    )
    TaskOwnership.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        task=legacy,
        courier=context.phone.user,
        revision=1,
    )
    published = {row["id"] for row in build(producer(context, "field_event.sync"))}
    assert str(legacy.pk) not in published
    assert str(context.task["task_id"]) in published
