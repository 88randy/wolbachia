"""Private notification delta delivery, read arbitration and bounded projection queries."""

from dataclasses import replace
from datetime import timedelta
from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from field_sync.cursor import decode_cursor
from field_sync.envelope import describe_payload
from field_sync.exceptions import InvalidCursorError
from field_sync.models import CourierChange
from field_sync.producers import ProducerContext, bundle_schema_version
from field_sync.selectors import list_courier_changes, producer_context
from field_sync.services import bootstrap_bundle, sync_batch
from geography.models import Quadrant
from notifications.models import FieldEventNotification, NotificationContext, NotificationRead
from notifications.producers import build_notifications, publish_change
from notifications.services import (
    NotificationDraft,
    delivery_transaction,
    mark_all_read,
    mark_read,
    publish_notification,
)
from organizations.models import all_scope
from organizations.scope import EffectiveScope
from tests.factories import (
    DeviceSessionFactory,
    FieldEventFactory,
    MembershipFactory,
    ReviewItemFactory,
)
from tests.ovitrap_support import CAPTURED, setup_field

pytestmark = pytest.mark.django_db


@pytest.fixture
def inbox_field():
    field = setup_field()
    field.profile.permission_codes += ["field.bootstrap", "notification.read"]
    field.profile.save(update_fields=["permission_codes"])
    DeviceSessionFactory(
        organization=field.batch.organization, user=field.batch.user, device=field.batch.device
    )
    return field


def publish(member, **values):
    with delivery_transaction(member) as locked:
        row = publish_notification(
            NotificationDraft(recipient=locked, code="field.event_rejected", **values)
        )
        event = FieldEventFactory(organization=member.organization)
        FieldEventNotification.objects.create(
            organization=member.organization,
            field_event=event,
            recipient=member,
            reason="event_rejected",
            notification=row,
            is_scope_resolved=True,
        )
        NotificationContext.objects.create(
            organization=member.organization,
            notification=row,
            center_id=row.center_id,
            quadrant_id=row.quadrant_id,
        )
        publish_change(locked, row)
        return row


def pull(field, cursor):
    position = decode_cursor(cursor, field.batch.organization.pk, field.batch.user.pk)
    return sync_batch(field.batch, [], position).changes


def test_old_cursor_delivers_new_notification_and_each_idempotent_read_change(inbox_field):
    field = inbox_field
    initial = bootstrap_bundle(field.batch)
    row = publish(field.membership)
    arrived = pull(field, initial["cursor"])
    assert arrived.notifications[0]["resource_id"] == str(row.pk)
    assert arrived.notifications[0]["data"]["read_at"] is None
    assert pull(field, arrived.cursor).notifications == []
    mark_read(field.membership, row.pk)
    first_receipt = NotificationRead.objects.get(notification=row).created_at
    mark_read(field.membership, row.pk)
    read = pull(field, arrived.cursor)
    assert len(read.notifications) == 1
    assert read.notifications[0]["data"]["read_at"] is not None
    assert NotificationRead.objects.get(notification=row).created_at == first_receipt
    assert bootstrap_bundle(field.batch)["notifications"] == [read.notifications[0]["data"]]
    assert sync_batch(field.batch, [], None).changes.notifications == []


def test_notification_scope_is_filtered_before_cursor_limit(inbox_field, settings):
    field = inbox_field
    for _index in range(3):
        publish(field.membership, center_id=uuid4(), quadrant_id=uuid4())
    visible = [
        publish(
            field.membership,
            center_id=field.point.block.quadrant.center_id,
            quadrant_id=field.point.block.quadrant_id,
        )
        for _index in range(2)
    ]
    paired = {
        "centers": {"mode": "selected", "ids": [str(field.point.block.quadrant.center_id)]},
        "quadrants": {"mode": "selected", "ids": [str(field.point.block.quadrant_id)]},
    }
    scope = EffectiveScope(((frozenset({"field.bootstrap", "notification.read"}), paired),))
    ctx = ProducerContext(
        field.batch.organization, field.batch.user, scope, CAPTURED, "field.bootstrap"
    )
    settings.API_CURSOR_PAGE_SIZE = 1
    first, has_more = list_courier_changes(ctx, 0)
    assert has_more
    assert [row.resource_id for row in first] == [str(visible[0].pk)]
    second, has_more = list_courier_changes(ctx, first[-1].sequence)
    assert not has_more
    assert [row.resource_id for row in second] == [str(visible[1].pk)]
    denied = replace(ctx, scope=EffectiveScope(((frozenset({"field.bootstrap"}), all_scope()),)))
    assert list_courier_changes(denied, 0) == ([], False)


def test_phone_notifications_queries_remain_bounded_when_rows_grow(inbox_field):
    field = inbox_field
    ctx = producer_context(field.batch, "field.bootstrap")

    def measure():
        with CaptureQueriesContext(connection) as captured:
            rows = build_notifications(ctx)
        return len(captured), len(rows)

    for _index in range(2):
        publish(field.membership)
    small, count = measure()
    assert count == 2
    for _index in range(8):
        publish(field.membership)
    large, count = measure()
    assert count == 10
    assert large == small
    assert large <= 10
    mark_all_read(field.membership)
    assert NotificationRead.objects.count() == 10
    assert CourierChange.objects.filter(kind="notifications").count() == 20


def test_phone_notification_queries_with_visible_review_references_remain_bounded(inbox_field):
    field = inbox_field
    field.profile.permission_codes.append("review_item.read")
    field.profile.save(update_fields=["permission_codes"])
    ctx = producer_context(field.batch, "field.bootstrap")
    identifiers = set()

    def add_reference():
        quadrant = Quadrant.objects.create(
            organization=field.batch.organization,
            center=field.point.block.quadrant.center,
            code=f"N49-REF-{len(identifiers)}",
        )
        payload = {
            "description": "Synthetic accident",
            "scope": {
                "center_id": str(field.point.block.quadrant.center_id),
                "quadrant_id": str(quadrant.pk),
            },
        }
        event = FieldEventFactory(
            organization=field.batch.organization,
            created_by=field.batch.user,
            device=field.batch.device,
            type="emergency.accident",
            payload=payload,
            payload_sha256=describe_payload(payload).sha256,
            status="in_review",
        )
        review = ReviewItemFactory(field_event=event, kind="in_review")
        identifiers.add(str(review.pk))
        publish(
            field.membership,
            object_kind="review_item",
            object_id=review.pk,
            params={"review_item_id": str(review.pk)},
        )

    def measure():
        with CaptureQueriesContext(connection) as captured:
            rows = build_notifications(ctx)
        assert {row["object_ref"]["id"] for row in rows} == identifiers
        assert all(row["object_ref"]["available"] for row in rows)
        return len(captured)

    add_reference()
    small = measure()
    for _index in range(9):
        add_reference()
    large = measure()
    assert large == small
    assert large <= 10


def test_adding_notification_producer_requires_bootstrap_for_old_schema_cursor(
    inbox_field, monkeypatch
):
    from field_sync import producers

    field = inbox_field
    current = bundle_schema_version()
    with monkeypatch.context() as old:
        old.setattr(
            producers,
            "PRODUCERS",
            {key: value for key, value in producers.PRODUCERS.items() if key != "notifications"},
        )
        old.setattr(producers, "BOOTSTRAP_SCHEMA_VERSION", 2)
        previous = bootstrap_bundle(field.batch)
    assert previous["schema_version"] != current
    with pytest.raises(InvalidCursorError):
        pull(field, previous["cursor"])
    assert bootstrap_bundle(field.batch)["schema_version"] == current


def test_authored_rejection_stays_visible_when_its_subject_is_outside_current_capture_scope(
    inbox_field,
):
    from rest_framework.test import APIClient

    from geography.models import Quadrant
    from notifications.field_events import generate
    from organizations.models import Center
    from reviews.models import ReviewSubjectScope
    from tests.factories import FieldEventFactory, ReviewItemFactory

    field = inbox_field
    own_quadrant = field.point.block.quadrant
    field.membership.scope = {
        "centers": {"mode": "selected", "ids": [str(own_quadrant.center_id)]},
        "quadrants": {"mode": "selected", "ids": [str(own_quadrant.pk)]},
    }
    field.membership.save(update_fields=["scope"])
    other_center = Center.objects.create(
        organization=field.batch.organization, code="N49-OTHER", name="Other center"
    )
    other_quadrant = Quadrant.objects.create(
        organization=field.batch.organization, center=other_center, code="N49-OTHER"
    )
    event = FieldEventFactory(
        organization=field.batch.organization,
        created_by=field.batch.user,
        status="rejected",
        status_code="out_of_scope",
    )
    ReviewItemFactory(field_event=event, kind="rejected", code=event.status_code)
    ReviewSubjectScope.objects.create(
        organization=field.batch.organization,
        created_by=field.batch.user,
        source_event=event,
        revision=1,
        is_resolved=True,
        contexts=[{"center_id": str(other_center.pk), "quadrant_id": str(other_quadrant.pk)}],
        proof={},
    )
    assert generate(event.pk) == 1
    client = APIClient()
    client.force_authenticate(field.batch.user)
    response = client.get("/api/v1/notifications/")
    assert response.status_code == 200
    assert len(response.data["results"]) == 1
    row = response.data["results"][0]
    assert row["code"] == "field.event_rejected"
    assert row["params"] == {}
    assert row["object_ref"]["id"] is None
    snapshot = bootstrap_bundle(field.batch)
    assert snapshot["notifications"] == [row]


@pytest.mark.parametrize("read_all", [False, True])
def test_reading_other_notification_types_does_not_publish_phone_changes(inbox_field, read_all):
    field = inbox_field
    row = publish_notification(NotificationDraft(recipient=field.membership))
    if read_all:
        mark_all_read(field.membership)
    else:
        mark_read(field.membership, row.pk)
    assert NotificationRead.objects.filter(notification=row).exists()
    assert not CourierChange.objects.filter(kind="notifications").exists()


def test_field_notices_without_a_phone_do_not_publish_creation_or_read_changes(inbox_field):
    field = inbox_field
    supervisor = MembershipFactory(organization=field.batch.organization, scope=all_scope())
    supervisor.profiles.add(field.profile)
    row = publish(supervisor)
    mark_read(supervisor, row.pk)
    assert NotificationRead.objects.filter(notification=row).exists()
    assert not CourierChange.objects.filter(kind="notifications").exists()


def test_bootstrap_keeps_all_unread_and_only_recent_read_notifications(inbox_field, monkeypatch):
    field = inbox_field
    clock = CAPTURED
    monkeypatch.setattr("django.utils.timezone.now", lambda: clock)
    old_unread = publish(field.membership)
    old_read = publish(field.membership)
    mark_read(field.membership, old_read.pk)
    clock += timedelta(days=31)
    boundary_read = publish(field.membership)
    mark_read(field.membership, boundary_read.pk)
    clock += timedelta(days=30)
    recent_read = publish(field.membership)
    mark_read(field.membership, recent_read.pk)
    ctx = replace(producer_context(field.batch, "field.bootstrap"), now=clock)
    assert {row["id"] for row in build_notifications(ctx)} == {
        str(old_unread.pk),
        str(boundary_read.pk),
        str(recent_read.pk),
    }
