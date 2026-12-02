"""Release capture cursors follow only the courier's own authored task ownership."""

from datetime import timedelta

import pytest

from core.time import local_day_start, localdate
from field_sync.cursor import decode_cursor
from field_sync.exceptions import InvalidCursorError
from field_sync.services import bootstrap_bundle, sync_batch
from geography.models import Quadrant
from organizations.models import all_scope
from releases.planning import schedule_release
from scheduling.selectors import schedule_revision, week_start
from scheduling.services import (
    AssignmentChange,
    PendingReassignment,
    change_assignment,
    reassign_pending,
)
from tests.test_field_sync_b_13 import batch_context
from tests.test_release_capture_139 import release_context as release_context_fixture

release_context = release_context_fixture
pytestmark = pytest.mark.django_db(transaction=True)


def test_unrelated_quadrant_planning_preserves_release_capture_cursor(release_context):
    context = release_context
    quadrant = Quadrant.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        center=context.center,
        code="SYNTHETIC-360-UNRELATED",
    )
    batch = batch_context(context.phone)
    first = bootstrap_bundle(batch)
    change_assignment(context.member, AssignmentChange(quadrant.pk, context.phone.user.pk, 0))
    cursor = decode_cursor(first["cursor"], context.organization.pk, context.phone.user.pk)

    pulled = sync_batch(batch, [], cursor).changes

    assert pulled.capture_context["scope_revision"] == first["scope_revision"]


def test_other_couriers_release_planning_and_reassignment_preserve_cursor(
    release_context, make_member
):
    context = release_context
    couriers = []
    for _ in range(2):
        courier, member = make_member(context.organization, ("field.bootstrap", "field_event.sync"))
        member.scope = all_scope()
        member.save(update_fields=["scope"])
        profile = member.profiles.get()
        profile.scope = all_scope()
        profile.save(update_fields=["scope"])
        couriers.append(courier)
    batch = batch_context(context.phone)
    first = bootstrap_bundle(batch)
    task = schedule_release(
        context.actor,
        context.permit.pk,
        {
            "release_point_id": context.release_point.pk,
            "courier_id": couriers[0].pk,
            "due_date": context.task["due_date"] + timedelta(days=1),
            "expected_revision": 1,
        },
    )
    cursor = decode_cursor(first["cursor"], context.organization.pk, context.phone.user.pk)
    planned = sync_batch(batch, [], cursor).changes
    assert planned.capture_context["scope_revision"] == first["scope_revision"]

    reassign_pending(
        context.member,
        PendingReassignment(
            (task["task_id"],), couriers[1].pk, schedule_revision(context.organization)
        ),
    )
    reassigned = sync_batch(batch, [], cursor).changes

    assert reassigned.capture_context["scope_revision"] == first["scope_revision"]


def test_own_reassignment_outside_task_window_still_invalidates_cursor(release_context):
    context = release_context
    monday = week_start(context.organization, localdate(context.organization, context.clock["now"]))
    context.clock["now"] = local_day_start(
        context.organization.timezone, monday + timedelta(days=7)
    )
    batch = batch_context(context.phone)
    first = bootstrap_bundle(batch)
    assert first["permits"][0]["capture"]["tasks"] == []
    reassign_pending(
        context.member,
        PendingReassignment(
            (context.task["task_id"],),
            context.phone.user.pk,
            schedule_revision(context.organization),
        ),
    )
    cursor = decode_cursor(first["cursor"], context.organization.pk, context.phone.user.pk)

    with pytest.raises(InvalidCursorError):
        sync_batch(batch, [], cursor)
