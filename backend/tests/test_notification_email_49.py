"""Selected critical mail channel: no private detail, scoped delivery and recoverable failures."""

import smtplib
from datetime import UTC, datetime, timedelta

import pytest
from django.core import mail
from django.db import connection
from django.utils import timezone

from organizations.models import Center, all_scope
from reviews.models import ReviewSubjectScope
from tests.factories import (
    FieldEventFactory,
    MembershipFactory,
    OrganizationFactory,
    ProfileFactory,
    ReviewItemFactory,
)

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture
def critical_email(settings):
    from notifications.models import FieldEventNotification, Notification

    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.WEB_BASE_URL = "https://wolbachia.example.test"
    organization = OrganizationFactory()
    member = MembershipFactory(organization=organization, scope=all_scope())
    profile = ProfileFactory(
        organization=organization,
        slug="supervisor",
        scope=all_scope(),
        permission_codes=["notification.read", "review_item.read"],
    )
    member.profiles.add(profile)
    center = Center.objects.create(organization=organization, code="EMAIL", name="Mail center")
    source = FieldEventFactory(
        organization=organization,
        type="release.record",
        status="rejected",
        status_code="permit_suspended",
        status_params={"severity": "critical"},
    )
    review = ReviewItemFactory(field_event=source)
    ReviewSubjectScope.objects.create(
        organization=organization,
        created_by=source.created_by,
        source_event=source,
        revision=1,
        is_resolved=True,
        contexts=[{"center_id": str(center.pk), "quadrant_id": None}],
    )
    notice = Notification.objects.create(
        organization=organization,
        recipient=member,
        kind="critical",
        code="field.critical_event",
        params={"review_item_id": str(review.pk)},
        center_id=center.pk,
        object_kind="review_item",
        object_id=review.pk,
    )
    FieldEventNotification.objects.create(
        organization=organization,
        recipient=member,
        field_event=source,
        reason="critical_event",
        notification=notice,
        is_scope_resolved=True,
    )
    return notice, member, profile


def test_critical_mail_has_only_generic_alert_and_authenticated_site_link(critical_email):
    from notifications.email_delivery import deliver_email
    from notifications.models import EmailDeliveryAttempt

    notice, member, _profile = critical_email
    assert deliver_email(notice.pk)
    assert deliver_email(notice.pk)
    assert len(mail.outbox) == 1
    message = mail.outbox[0]
    assert message.to == [member.user.email]
    assert "https://wolbachia.example.test" in message.body
    assert str(notice.pk) not in message.body
    assert str(notice.recipient_id) not in message.body
    assert not any(key in message.body for key in ("permit_suspended", "release.record"))
    assert str(notice.pk) in message.extra_headers["Message-ID"]
    assert list(EmailDeliveryAttempt.objects.values_list("status", "code")) == [
        ("sent", "email_sent")
    ]


def test_critical_mail_failure_is_durable_and_retry_preserves_inbox(critical_email, monkeypatch):
    from notifications.email_delivery import EMAIL_RETRY_BASE_SECONDS, deliver_email
    from notifications.models import EmailDeliveryAttempt, Notification

    notice, _member, _profile = critical_email
    original = mail.EmailMessage.send

    def refused(_message, **_kwargs):
        assert not connection.in_atomic_block
        raise smtplib.SMTPException("private server response must not persist")

    monkeypatch.setattr(mail.EmailMessage, "send", refused)
    assert not deliver_email(notice.pk)
    assert EmailDeliveryAttempt.objects.get(notification=notice).code == "email_failed"
    assert Notification.objects.filter(pk=notice.pk).exists()
    monkeypatch.setattr(mail.EmailMessage, "send", original)
    failed_at = EmailDeliveryAttempt.objects.get(notification=notice).created_at
    monkeypatch.setattr(
        timezone, "now", lambda: failed_at + timedelta(seconds=EMAIL_RETRY_BASE_SECONDS)
    )
    assert deliver_email(notice.pk)
    assert list(
        EmailDeliveryAttempt.objects.filter(notification=notice)
        .order_by("created_at", "pk")
        .values_list("status", flat=True)
    ) == ["failed", "sent"]


@pytest.mark.parametrize("change", ["inactive", "scope", "permission", "courier"])
def test_critical_mail_rechecks_recipient_before_sending(critical_email, change):
    from notifications.email_delivery import deliver_email
    from notifications.models import EmailDeliveryAttempt

    notice, member, profile = critical_email
    if change == "inactive":
        member.is_active = False
        member.save(update_fields=["is_active"])
    elif change == "scope":
        profile.scope = {
            "centers": {"mode": "none", "ids": []},
            "quadrants": {"mode": "none", "ids": []},
        }
        profile.save(update_fields=["scope"])
    elif change == "permission":
        profile.permission_codes = ["notification.read"]
        profile.save(update_fields=["permission_codes"])
    else:
        profile.slug = "courier"
        profile.save(update_fields=["slug"])
    assert not deliver_email(notice.pk)
    assert not getattr(mail, "outbox", [])
    assert (
        EmailDeliveryAttempt.objects.get(notification=notice).code == "email_recipient_unavailable"
    )


def test_missing_email_stays_at_one_row_until_contact_is_corrected(critical_email, monkeypatch):
    from notifications.email_delivery import deliver_email, recover_email_page
    from notifications.models import EmailDeliveryAttempt
    from notifications.tasks import send_critical_notification_email

    notice, member, _profile = critical_email
    address = member.user.email
    member.user.email = ""
    member.user.save(update_fields=["email"])
    assert not deliver_email(notice.pk)
    assert EmailDeliveryAttempt.objects.get(notification=notice).code == "email_address_missing"
    scheduled = []
    monkeypatch.setattr(send_critical_notification_email, "delay", scheduled.append)
    for day in range(1, 8):
        monkeypatch.setattr(timezone, "now", lambda day=day: datetime(2030, 1, day, tzinfo=UTC))
        assert recover_email_page() == 0
        assert not deliver_email(notice.pk)
    assert scheduled == []
    assert EmailDeliveryAttempt.objects.filter(notification=notice).count() == 1
    member.user.email = address
    member.user.save(update_fields=["email"])
    assert recover_email_page() == 1
    assert scheduled == [str(notice.pk)]
    assert deliver_email(notice.pk)
    assert len(mail.outbox) == 1


def test_recovery_and_duplicate_workers_observe_last_attempt_backoff(critical_email, monkeypatch):
    from notifications.email_delivery import (
        EMAIL_RETRY_BASE_SECONDS,
        deliver_email,
        recover_email_page,
    )
    from notifications.models import EmailDeliveryAttempt
    from notifications.tasks import send_critical_notification_email

    notice, _member, _profile = critical_email
    instant = datetime(2030, 1, 1, tzinfo=UTC)
    monkeypatch.setattr(timezone, "now", lambda: instant)
    monkeypatch.setattr(mail.EmailMessage, "send", lambda *_args, **_kwargs: 0)
    monkeypatch.setattr(
        send_critical_notification_email, "delay", lambda value: deliver_email(value)
    )
    assert recover_email_page() == 1
    for elapsed in (0, EMAIL_RETRY_BASE_SECONDS - 1):
        monkeypatch.setattr(
            timezone, "now", lambda elapsed=elapsed: instant + timedelta(seconds=elapsed)
        )
        assert recover_email_page() == 0
        assert not deliver_email(notice.pk)
    assert EmailDeliveryAttempt.objects.filter(notification=notice).count() == 1
    instant += timedelta(seconds=EMAIL_RETRY_BASE_SECONDS)
    monkeypatch.setattr(timezone, "now", lambda: instant)
    assert recover_email_page() == 1
    instant += timedelta(seconds=EMAIL_RETRY_BASE_SECONDS)
    monkeypatch.setattr(timezone, "now", lambda: instant)
    assert recover_email_page() == 0
    assert EmailDeliveryAttempt.objects.filter(notification=notice).count() == 2


def test_repeated_email_recovery_stops_at_failed_final(critical_email, monkeypatch, caplog):
    from notifications.email_delivery import EMAIL_MAX_ATTEMPTS, deliver_email, recover_email_page
    from notifications.models import EmailDeliveryAttempt
    from notifications.tasks import send_critical_notification_email

    notice, _member, _profile = critical_email
    instant = datetime(2030, 1, 1, tzinfo=UTC)
    monkeypatch.setattr(mail.EmailMessage, "send", lambda *_args, **_kwargs: 0)
    monkeypatch.setattr(
        send_critical_notification_email, "delay", lambda value: deliver_email(value)
    )
    for _iteration in range(EMAIL_MAX_ATTEMPTS * 3):
        monkeypatch.setattr(timezone, "now", lambda instant=instant: instant)
        recover_email_page()
        assert not deliver_email(notice.pk)
        instant += timedelta(days=1)
    attempts = EmailDeliveryAttempt.objects.filter(notification=notice).order_by("created_at", "pk")
    assert attempts.count() == EMAIL_MAX_ATTEMPTS
    assert attempts.last().status == "failed_final"
    assert (
        len([record for record in caplog.records if record.name == "notifications.email_delivery"])
        == EMAIL_MAX_ATTEMPTS
    )


@pytest.mark.parametrize(
    ("languages", "subject"),
    [
        (["es-MX", "en"], "Wolbachia: alerta crítica"),
        (["en", "es-MX"], "Wolbachia: critical alert"),
    ],
)
def test_critical_email_uses_organization_first_language(critical_email, languages, subject):
    from notifications.email_delivery import deliver_email

    notice, member, _profile = critical_email
    member.organization.languages = languages
    member.organization.save(update_fields=["languages"])
    assert deliver_email(notice.pk)
    assert mail.outbox[0].subject == subject
