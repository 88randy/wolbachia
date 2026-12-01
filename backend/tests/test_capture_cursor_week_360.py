"""Candidate windows may shrink without changing the courier's capture authority."""

from dataclasses import replace
from datetime import timedelta

import pytest

from core.time import local_day_start, localdate
from field_sync.cursor import decode_cursor
from field_sync.exceptions import InvalidCursorError
from field_sync.services import bootstrap_bundle, sync_batch
from organizations.models import all_scope
from scheduling.selectors import schedule_revision, week_start
from scheduling.services import PendingReassignment, reassign_pending
from tests.test_field_sync_b_13 import batch_context
from tests.test_release_capture_139 import release_context as release_context_fixture
from tests.test_sample_capture_139 import sample_context as sample_context_fixture
from tests.test_sample_capture_139 import samples_context as samples_context_fixture

release_context = release_context_fixture
sample_context = sample_context_fixture
samples_context = samples_context_fixture
pytestmark = pytest.mark.django_db(transaction=True)


def next_monday(organization, now):
    start = week_start(organization, localdate(organization, now))
    return local_day_start(organization.timezone, start + timedelta(days=7))


def test_sample_candidate_leaves_window_without_invalidating_monday_cursor(sample_context):
    context = sample_context
    organization = context.field.batch.organization
    monday = next_monday(organization, context.clock["now"]) + timedelta(days=7)
    # The previous-week reading is still a candidate on the following Sunday.
    context.clock["now"] = monday - timedelta(hours=1)
    context.field.batch = replace(
        context.field.batch, sent_at=context.clock["now"], received_at=context.clock["now"]
    )
    first = bootstrap_bundle(context.field.batch)
    assert str(context.reading.pk) in {row["id"] for row in first["sample_capture"]["sources"]}

    context.clock["now"] = monday
    batch = replace(context.field.batch, sent_at=monday, received_at=monday)
    cursor = decode_cursor(first["cursor"], organization.pk, batch.user.pk)
    pulled = sync_batch(batch, [], cursor).changes

    assert pulled.sample_capture["sources"] == []
    assert pulled.sample_capture["version"] != first["sample_capture"]["version"]
    assert pulled.capture_context["scope_revision"] == first["scope_revision"]


def test_release_task_leaves_window_without_invalidating_monday_cursor(release_context):
    context = release_context
    monday = next_monday(context.organization, context.clock["now"])
    # Both observations follow the fixture's permit/lot expiry, isolating the task window.
    context.clock["now"] = monday - timedelta(hours=1)
    first = bootstrap_bundle(batch_context(context.phone))
    (permit,) = first["permits"]
    assert [row["id"] for row in permit["capture"]["tasks"]] == [str(context.task["task_id"])]

    context.clock["now"] = monday
    batch = batch_context(context.phone)
    cursor = decode_cursor(first["cursor"], context.organization.pk, context.phone.user.pk)
    pulled = sync_batch(batch, [], cursor).changes
    fresh = bootstrap_bundle(batch)

    assert fresh["permits"][0]["capture"]["tasks"] == []
    assert fresh["permits"][0]["capture"]["version"] != permit["capture"]["version"]
    assert pulled.capture_context["scope_revision"] == first["scope_revision"]


def test_real_release_task_reassignment_still_invalidates_the_cursor(release_context, make_member):
    context = release_context
    batch = batch_context(context.phone)
    first = bootstrap_bundle(batch)
    courier, member = make_member(context.organization, ("field.bootstrap", "field_event.sync"))
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    profile = member.profiles.get()
    profile.scope = all_scope()
    profile.save(update_fields=["scope"])
    reassign_pending(
        context.member,
        PendingReassignment(
            (context.task["task_id"],), courier.pk, schedule_revision(context.organization)
        ),
    )
    cursor = decode_cursor(first["cursor"], context.organization.pk, context.phone.user.pk)

    with pytest.raises(InvalidCursorError):
        sync_batch(batch, [], cursor)
