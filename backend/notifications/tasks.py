"""ID-only Celery orchestration; immutable sources/outcomes survive broker loss."""

from datetime import datetime
from uuid import UUID

from celery import shared_task
from django.db.models import Exists, OuterRef, Q

from field_sync.exceptions import SyncInProgressError


@shared_task(
    autoretry_for=(SyncInProgressError,), retry_backoff=True, max_retries=5, acks_late=True
)
def generate_field_event_notifications(identifier: str) -> int:
    from notifications.field_events import generate

    return generate(UUID(identifier))


@shared_task(
    autoretry_for=(SyncInProgressError,), retry_backoff=True, max_retries=5, acks_late=True
)
def send_critical_notification_email(identifier: str) -> bool:
    from notifications.email_delivery import deliver_email

    return deliver_email(UUID(identifier))


@shared_task
def recover_critical_email(created_at: str | None = None, identifier: str | None = None) -> int:
    from notifications.email_delivery import recover_email_page

    after = (
        None
        if created_at is None or identifier is None
        else (datetime.fromisoformat(created_at), UUID(identifier))
    )
    return recover_email_page(after)


@shared_task
def recover_field_notifications(
    created_at: str | None = None, identifier: str | None = None
) -> int:
    """Keyset recovery advances past every page, including failed/temporarily locked sources."""
    from field_sync.models import FieldEvent
    from notifications.field_events import CRITICAL_TYPES, get_generation_cutoff
    from notifications.models import FieldNotificationGeneration

    cutoff = get_generation_cutoff()
    if cutoff is None:
        return 0
    completed = FieldNotificationGeneration.objects.filter(field_event_id=OuterRef("pk"))
    rows = (
        FieldEvent.objects.filter(
            Q(status__in=["rejected", "in_review"]) | Q(type__in=CRITICAL_TYPES)
        )
        .annotate(is_generated=Exists(completed))
        .filter(is_generated=False, created_at__gte=cutoff)
    )
    if created_at is not None and identifier is not None:
        at = datetime.fromisoformat(created_at)
        rows = rows.filter(Q(created_at__gt=at) | Q(created_at=at, pk__gt=UUID(identifier)))
    page = list(rows.order_by("created_at", "pk").values_list("created_at", "pk")[:101])
    for _at, source_id in page[:100]:
        generate_field_event_notifications.delay(str(source_id))
    if len(page) > 100:
        at, source_id = page[99]
        recover_field_notifications.delay(at.isoformat(), str(source_id))
    return min(100, len(page))


@shared_task
def notify_silent_devices() -> int:
    from core.time import server_now
    from notifications.operations import notify_silent_devices as scan

    return scan(server_now())
