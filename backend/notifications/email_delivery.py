"""Critical SMTP delivery after commit; durable outcomes are independent of inbox facts.

SMTP has no exactly-once receipt protocol. A crash after server acceptance and before
our sent outcome can repeat the generic email; the stable Message-ID identifies that retry.
"""

import logging
import smtplib
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta
from uuid import UUID

from django.conf import settings
from django.core.mail import EmailMessage, get_connection
from django.db import connection
from django.db.models import Exists, F, OuterRef, Prefetch, Q
from django.template.loader import render_to_string
from django.utils import timezone

from field_sync.exceptions import SyncInProgressError
from field_sync.services import advisory_key
from notifications.delivery_models import EmailDeliveryAttempt, EmailDeliveryStatus
from notifications.models import Notification

logger = logging.getLogger(__name__)
EMAIL_TIMEOUT_SECONDS = 10
TERMINAL_STATUSES = (
    EmailDeliveryStatus.SENT,
    EmailDeliveryStatus.SKIPPED,
    EmailDeliveryStatus.FAILED_FINAL,
)
TEMPLATE_PREFIX = "notifications/email/critical_alert"


def max_attempts() -> int:
    return int(settings.NOTIFICATION_EMAIL_MAX_ATTEMPTS)


def _retry_delay(attempt_count: int) -> timedelta:
    """Exponential backoff from the configured base, capped so a long outage keeps probing."""
    seconds = settings.NOTIFICATION_EMAIL_RETRY_BASE_SECONDS * 2 ** (attempt_count - 1)
    return timedelta(seconds=min(seconds, settings.NOTIFICATION_EMAIL_RETRY_MAX_SECONDS))


@contextmanager
def _delivery_lock(identifier: UUID) -> Iterator[None]:
    """A session arbiter excludes duplicate workers without retaining a DB transaction."""
    if connection.in_atomic_block:
        raise RuntimeError("Email delivery must run after the database transaction commits.")
    key = advisory_key("notification_email", identifier)
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(%s)", [key])
        if not cursor.fetchone()[0]:
            raise SyncInProgressError
    try:
        yield
    finally:
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_unlock(%s)", [key])


def deliver_email(notification_id: UUID) -> bool:
    """Attempt one currently eligible critical alert; successful retries never resend."""
    with _delivery_lock(notification_id):
        notice = (
            Notification.objects.select_related("recipient__user", "recipient__organization")
            .filter(pk=notification_id, kind="critical")
            .first()
        )
        if notice is None:
            return False
        terminal = notice.email_attempts.filter(status__in=TERMINAL_STATUSES).first()
        if terminal is not None:
            return terminal.status == EmailDeliveryStatus.SENT
        attempts = list(notice.email_attempts.order_by("-created_at", "-pk")[: max_attempts()])
        if not _retry_due(attempts, bool(notice.recipient.user.email)):
            return False
        return _deliver_current(notice, len(attempts))


def _retry_due(attempts: list[EmailDeliveryAttempt], has_address: bool) -> bool:
    if not attempts:
        return True
    last = attempts[0]
    if len(attempts) >= max_attempts() or last.status in TERMINAL_STATUSES:
        return False
    if last.code == "email_address_missing":
        return has_address
    return timezone.now() >= last.created_at + _retry_delay(len(attempts))


def _deliver_current(notice: Notification, attempt_count: int) -> bool:
    from notifications.field_events import email_eligible
    from notifications.models import FieldEventNotification

    origin = (
        FieldEventNotification.objects.select_related("field_event__organization")
        .filter(
            notification=notice, organization_id=notice.organization_id, reason="critical_event"
        )
        .first()
    )
    if origin is None or not email_eligible(notice.recipient, origin.field_event):
        return _record(notice, EmailDeliveryStatus.SKIPPED, "email_recipient_unavailable")
    if not notice.recipient.user.email:
        return _record_failure(notice, "email_address_missing", attempt_count)
    try:
        sent = _send_generic(notice)
    except (smtplib.SMTPException, OSError):
        return _record_failure(notice, "email_failed", attempt_count)
    if not sent:
        return _record_failure(notice, "email_failed", attempt_count)
    return _record(notice, EmailDeliveryStatus.SENT, "email_sent")


def _record_failure(notice: Notification, code: str, attempt_count: int) -> bool:
    status = (
        EmailDeliveryStatus.FAILED_FINAL
        if attempt_count + 1 >= max_attempts()
        else EmailDeliveryStatus.FAILED
    )
    return _record(notice, status, code)


def _send_generic(notice: Notification) -> bool:
    languages = notice.recipient.organization.languages
    locale = "en" if languages and languages[0].lower().startswith("en") else "es-MX"
    context = {"url": settings.WEB_BASE_URL}
    subject = render_to_string(f"{TEMPLATE_PREFIX}_subject.{locale}.txt", context)
    body = render_to_string(f"{TEMPLATE_PREFIX}_body.{locale}.txt", context)
    backend = get_connection(timeout=EMAIL_TIMEOUT_SECONDS)
    message = EmailMessage(
        subject=" ".join(subject.split()),
        body=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[notice.recipient.user.email],
        connection=backend,
        headers={"Message-ID": f"<notification-{notice.pk}@wolbachia>"},
    )
    return message.send(fail_silently=False) == 1


def _record(notice: Notification, status: str, code: str) -> bool:
    EmailDeliveryAttempt.objects.create(
        organization_id=notice.organization_id, notification=notice, status=status, code=code
    )
    logger.log(
        logging.WARNING
        if status in (EmailDeliveryStatus.FAILED, EmailDeliveryStatus.FAILED_FINAL)
        else logging.INFO,
        "event=notification_email notification=%s organization=%s code=%s",
        notice.pk,
        notice.organization_id,
        code,
    )
    return status == EmailDeliveryStatus.SENT


def recover_email_page(after: tuple[datetime, UUID] | None = None, limit: int = 100) -> int:
    """Schedule only due retries; the locked worker rechecks this same durable policy."""
    from notifications.models import FieldEventNotification
    from notifications.tasks import recover_critical_email, send_critical_notification_email

    terminal = EmailDeliveryAttempt.objects.filter(
        notification_id=OuterRef("notification_id"), status__in=TERMINAL_STATUSES
    )
    rows = (
        FieldEventNotification.objects.filter(reason="critical_event")
        .exclude(recipient__user_id=F("field_event__created_by_id"))
        .annotate(is_terminal=Exists(terminal))
        .filter(is_terminal=False)
        .select_related("notification__recipient__user")
        .prefetch_related(
            Prefetch(
                "notification__email_attempts",
                queryset=EmailDeliveryAttempt.objects.order_by("-created_at", "-pk")[
                    : max_attempts()
                ],
                to_attr="recent_email_attempts",
            )
        )
    )
    if after is not None:
        at, identifier = after
        rows = rows.filter(Q(created_at__gt=at) | Q(created_at=at, pk__gt=identifier))
    page = list(rows.order_by("created_at", "pk")[: limit + 1])
    scheduled = 0
    for row in page[:limit]:
        if _retry_due(
            row.notification.recent_email_attempts,  # type: ignore[attr-defined]  # bounded Prefetch
            bool(row.notification.recipient.user.email),
        ):
            send_critical_notification_email.delay(str(row.notification_id))
            scheduled += 1
    if len(page) > limit:
        last = page[limit - 1]
        recover_critical_email.delay(last.created_at.isoformat(), str(last.pk))
    return scheduled
