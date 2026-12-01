"""Lost enqueue recovery and database preservation of immutable notification history."""

import importlib
from datetime import UTC, datetime
from uuid import UUID

import pytest
from django.db import DatabaseError, connection, transaction

from field_sync.models import FieldEvent
from notifications import tasks
from notifications.field_events import generate
from notifications.models import FieldEventNotification, FieldNotificationGeneration
from reviews.models import ReviewItem
from tests.factories import FieldEventFactory
from tests.test_field_event_notifications_49 import recipients as recipients
from tests.test_field_event_notifications_49 import source

pytestmark = pytest.mark.django_db


def test_predeployment_event_is_never_recovered_or_notified(recipients, monkeypatch):
    with monkeypatch.context() as historical_clock:
        historical_clock.setattr(
            "django.utils.timezone.now", lambda: datetime(2000, 1, 1, tzinfo=UTC)
        )
        historical = source(recipients, type="emergency.accident", status="in_review")
    scheduled = []
    monkeypatch.setattr(tasks.generate_field_event_notifications, "delay", scheduled.append)

    assert tasks.recover_field_notifications() == 0
    assert scheduled == []
    assert generate(historical.pk) == 0
    assert not FieldEventNotification.objects.filter(field_event=historical).exists()


def test_recovery_generates_sources_after_lost_enqueue_and_skips_completed_work(
    recipients, monkeypatch
):
    pending = source(recipients)
    completed = source(recipients, status="in_review")
    critical = source(recipients, type="emergency.accident", status="accepted")
    irrelevant = source(recipients, status="accepted")
    generate(completed.pk)
    scheduled = []
    monkeypatch.setattr(tasks.generate_field_event_notifications, "delay", scheduled.append)

    assert tasks.recover_field_notifications() == 2
    assert {UUID(identifier) for identifier in scheduled} == {pending.pk, critical.pk}
    assert str(irrelevant.pk) not in scheduled
    for identifier in scheduled:
        generate(UUID(identifier))
    scheduled.clear()

    assert tasks.recover_field_notifications() == 0
    assert scheduled == []
    assert FieldNotificationGeneration.objects.filter(field_event=pending).exists()
    assert FieldEventNotification.objects.filter(field_event=pending).count() == 2


def test_recovery_continues_past_a_full_page_of_unfinished_sources(recipients, monkeypatch):
    first = source(recipients)
    following = FieldEventFactory.build_batch(
        100,
        organization=first.organization,
        created_by=first.created_by,
        device=first.device,
        status="rejected",
        status_code="invalid_payload",
    )
    FieldEvent.objects.bulk_create(following)
    ReviewItem.objects.bulk_create(
        [
            ReviewItem(
                organization=event.organization,
                created_by=event.created_by,
                field_event=event,
                courier=event.created_by,
                device=event.device,
                courier_sequence=index,
                kind="rejected",
                code=event.status_code,
                event_type=event.type,
            )
            for index, event in enumerate(following, start=2)
        ]
    )
    expected = [
        str(identifier)
        for identifier in FieldEvent.objects.order_by("created_at", "pk").values_list(
            "pk", flat=True
        )
    ]
    scheduled, continuations = [], []
    monkeypatch.setattr(tasks.generate_field_event_notifications, "delay", scheduled.append)
    monkeypatch.setattr(
        tasks.recover_field_notifications, "delay", lambda *position: continuations.append(position)
    )

    assert tasks.recover_field_notifications() == 100
    assert scheduled == expected[:100]
    assert len(continuations) == 1
    # No worker has completed the first page; the continuation must still advance.
    assert tasks.recover_field_notifications(*continuations[0]) == 1
    assert scheduled == expected
    assert len(continuations) == 1


def test_source_link_cannot_attach_a_foreign_organization_event(recipients):
    event = source(recipients)
    generate(event.pk)
    retained = FieldEventNotification.objects.get(field_event=event, recipient=recipients.courier)
    foreign = FieldEventFactory(status="rejected")

    with (
        pytest.raises(DatabaseError, match="Notification source ownership mismatch"),
        transaction.atomic(),
    ):
        FieldEventNotification.objects.create(
            organization=event.organization,
            field_event=foreign,
            recipient=recipients.courier,
            reason="event_rejected",
            notification=retained.notification,
            is_scope_resolved=False,
        )

    assert FieldEventNotification.objects.get(pk=retained.pk).field_event_id == event.pk
    assert not FieldEventNotification.objects.filter(field_event=foreign).exists()


@pytest.mark.parametrize(
    "statement",
    [
        "UPDATE notifications_fieldeventnotification SET reason = 'critical_event' WHERE id = %s",
        "DELETE FROM notifications_fieldeventnotification WHERE id = %s",
    ],
)
def test_database_refuses_notification_source_rewrite_or_delete(recipients, statement):
    event = source(recipients)
    generate(event.pk)
    retained = FieldEventNotification.objects.get(field_event=event, recipient=recipients.courier)

    with (
        pytest.raises(DatabaseError, match="Notification source history is insert-only"),
        transaction.atomic(),
        connection.cursor() as cursor,
    ):
        cursor.execute(statement, [retained.pk])

    assert FieldEventNotification.objects.get(pk=retained.pk).reason == "event_rejected"


def test_migration_downgrade_refuses_existing_history_before_removing_guards(recipients):
    migration = importlib.import_module(
        "notifications.migrations.0004_fieldnotificationgeneration_notificationcontext_and_more"
    )
    event = source(recipients)
    generate(event.pk)
    retained = FieldEventNotification.objects.get(field_event=event, recipient=recipients.courier)

    with (
        pytest.raises(DatabaseError, match="Cannot downgrade while immutable field notification"),
        transaction.atomic(),
        connection.cursor() as cursor,
    ):
        cursor.execute(migration.REVERSE_GUARDS)

    assert FieldNotificationGeneration.objects.filter(field_event=event).exists()
    assert FieldEventNotification.objects.get(pk=retained.pk).field_event_id == event.pk
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT tgenabled FROM pg_trigger WHERE tgname = %s",
            ["notifications_fieldeventnotification_guard"],
        )
        assert cursor.fetchone() == ("O",)
