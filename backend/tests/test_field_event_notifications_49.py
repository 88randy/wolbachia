"""#49 producer invariants; inbox paging/read policy remains owned by #150."""

from concurrent.futures import ThreadPoolExecutor
from functools import partial
from threading import Event
from types import SimpleNamespace

import pytest
from django.db import close_old_connections, connection, transaction
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from field_sync.envelope import describe_payload
from field_sync.exceptions import SyncInProgressError
from geography.models import Quadrant
from incidents.models import IncidentTypeVersion
from notifications.field_events import enqueue_field_event, generate
from notifications.models import (
    FieldEventNotification,
    FieldNotificationGeneration,
    Notification,
    NotificationRead,
    PreferenceVersion,
)
from notifications.services import mark_all_read
from organizations.models import Center, Profile, all_scope
from reviews.inspection import original_source_envelope
from reviews.models import ReviewSourceSnapshot, ReviewSubjectScope
from reviews.services import create_review_item
from reviews.source_identity import envelope_metadata
from tests.factories import (
    CatalogItemFactory,
    FieldEventFactory,
    MembershipFactory,
    OrganizationFactory,
    ReviewItemFactory,
)

pytestmark = pytest.mark.django_db
BASE = "/api/v1/notifications/"


def paired_scope(center, quadrant):
    return {
        "centers": {"mode": "selected", "ids": [str(center.pk)]},
        "quadrants": {"mode": "selected", "ids": [str(quadrant.pk)]},
    }


def member(organization, slug, scope=None):
    profile, _ = Profile.objects.get_or_create(
        organization=organization,
        slug=slug,
        defaults={
            "label_es": slug,
            "label_en": slug,
            "scope": all_scope(),
            "permission_codes": ["notification.read", "review_item.read"],
        },
    )
    recipient = MembershipFactory(organization=organization, scope=scope or all_scope())
    recipient.profiles.add(profile)
    return recipient


@pytest.fixture
def recipients():
    organization = OrganizationFactory()
    center = Center.objects.create(
        organization=organization, code="N49-C1", name="Synthetic center"
    )
    quadrant = Quadrant.objects.create(organization=organization, center=center, code="N49-Q1")
    return SimpleNamespace(
        organization=organization,
        center=center,
        quadrant=quadrant,
        courier=member(organization, "courier"),
        supervisor=member(organization, "supervisor", paired_scope(center, quadrant)),
    )


def source(recipients, **changes):
    payload = changes.pop("payload", {"text": "synthetic field observation"})
    contexts = changes.pop(
        "contexts",
        [{"center_id": str(recipients.center.pk), "quadrant_id": str(recipients.quadrant.pk)}],
    )
    event = FieldEventFactory(
        organization=recipients.organization,
        created_by=recipients.courier.user,
        payload=payload,
        payload_sha256=describe_payload(payload).sha256,
        **{"status": "rejected", "status_code": "invalid_payload", **changes},
    )
    if event.status != "accepted":
        ReviewItemFactory(field_event=event, kind=event.status, code=event.status_code)
    ReviewSubjectScope.objects.create(
        organization=event.organization,
        created_by=event.created_by,
        source_event=event,
        revision=1,
        is_resolved=True,
        contexts=contexts,
        proof={"kind": "synthetic_ingestion_subject"},
    )
    return event


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("mode", ["none", "selected"])
def test_supervisor_without_usable_inbox_scope_gets_no_notice_or_email(
    recipients, settings, monkeypatch, mode
):
    from django.core import mail

    from notifications.email_delivery import deliver_email
    from notifications.tasks import send_critical_notification_email

    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    recipients.supervisor.scope["quadrants"] = {"mode": mode, "ids": []}
    recipients.supervisor.save(update_fields=["scope"])
    client = APIClient()
    client.force_authenticate(recipients.supervisor.user)
    assert client.get(BASE, HTTP_X_ORGANIZATION=str(recipients.organization.pk)).status_code == 403
    monkeypatch.setattr(send_critical_notification_email, "delay", deliver_email)
    event = source(
        recipients,
        type="emergency.accident",
        status="in_review",
        contexts=[{"center_id": str(recipients.center.pk), "quadrant_id": None}],
    )

    assert generate(event.pk) == 2
    assert not Notification.objects.filter(recipient=recipients.supervisor).exists()
    assert not getattr(mail, "outbox", [])


@pytest.mark.parametrize("status", ["rejected", "in_review"])
def test_review_generation_routes_current_scope_and_replay_is_idempotent(recipients, status):
    event = source(recipients, status=status)
    other_center = Center.objects.create(
        organization=recipients.organization, code="N49-C2", name="Other synthetic center"
    )
    other_quadrant = Quadrant.objects.create(
        organization=recipients.organization, center=other_center, code="N49-Q2"
    )
    same_center_other_quadrant = Quadrant.objects.create(
        organization=recipients.organization, center=recipients.center, code="N49-Q3"
    )
    excluded = [
        member(recipients.organization, "supervisor", paired_scope(other_center, other_quadrant)),
        member(
            recipients.organization,
            "supervisor",
            paired_scope(recipients.center, same_center_other_quadrant),
        ),
        member(OrganizationFactory(), "supervisor"),
    ]
    coordinator = member(
        recipients.organization, "coordinator", paired_scope(recipients.center, recipients.quadrant)
    )

    assert generate(event.pk) == 2
    assert generate(event.pk) == 0
    links = FieldEventNotification.objects.filter(field_event=event)
    assert set(links.values_list("recipient_id", "reason")) == {
        (recipient.pk, f"event_{status}")
        for recipient in (recipients.courier, recipients.supervisor)
    }
    assert not links.filter(recipient=coordinator).exists()
    assert not Notification.objects.filter(recipient__in=excluded).exists()
    assert set(Notification.objects.values_list("code", flat=True)) == {f"field.event_{status}"}


def test_coordinator_receives_only_critical_reason_when_source_also_requires_review(recipients):
    coordinator = member(
        recipients.organization, "coordinator", paired_scope(recipients.center, recipients.quadrant)
    )
    event = source(recipients, type="emergency.accident", status="in_review")

    assert generate(event.pk) == 5
    assert list(
        FieldEventNotification.objects.filter(recipient=coordinator).values_list(
            "reason", flat=True
        )
    ) == ["critical_event"]


@pytest.mark.django_db(transaction=True)
def test_generation_without_reasons_records_completion_while_org_and_couriers_are_locked(
    recipients,
):
    from field_sync.envelope import CourierContext
    from field_sync.services import lock_courier_batches
    from organizations.models import Organization

    event = source(recipients, type="emergency.accident.extra", status="accepted")

    def generate_without_locks():
        close_old_connections()
        try:
            return generate(event.pk)
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=1) as executor, transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=recipients.organization.pk)
        for recipient in (recipients.courier, recipients.supervisor):
            lock_courier_batches(CourierContext(recipients.organization, recipient.user))
        assert executor.submit(generate_without_locks).result(timeout=10) == 0

    assert FieldNotificationGeneration.objects.filter(field_event=event).count() == 1
    assert not FieldEventNotification.objects.filter(field_event=event).exists()
    assert not Notification.objects.exists()


@pytest.mark.parametrize(
    ("event_type", "is_critical"),
    [("emergency.accident", True), ("emergency.accident.extra", False)],
)
def test_critical_generation_uses_exact_registered_type(recipients, event_type, is_critical):
    event = source(recipients, type=event_type, status="accepted")

    assert generate(event.pk) == (2 if is_critical else 0)
    assert generate(event.pk) == 0
    assert set(FieldEventNotification.objects.values_list("reason", flat=True)) == (
        {"critical_event"} if is_critical else set()
    )


def test_review_hook_dispatches_only_after_commit(
    recipients, monkeypatch, django_capture_on_commit_callbacks
):
    scheduled = []
    monkeypatch.setattr(
        "notifications.tasks.generate_field_event_notifications.delay", scheduled.append
    )
    event = FieldEventFactory(
        organization=recipients.organization, created_by=recipients.courier.user, status="rejected"
    )
    with django_capture_on_commit_callbacks(execute=True), transaction.atomic():
        create_review_item(event)
        assert scheduled == []
    assert scheduled == [str(event.pk)]
    with django_capture_on_commit_callbacks(execute=True), transaction.atomic():
        enqueue_field_event(event)
        transaction.set_rollback(True)
    assert scheduled == [str(event.pk)]


def test_release_critical_reason_is_separate_from_rejection_and_still_idempotent(recipients):
    event = source(
        recipients,
        type="release.record",
        status_code="permit_suspended",
        status_params={"severity": "critical"},
    )

    assert generate(event.pk) == 4
    assert generate(event.pk) == 0
    assert set(FieldEventNotification.objects.values_list("recipient_id", "reason")) == {
        (recipient.pk, reason)
        for recipient in (recipients.courier, recipients.supervisor)
        for reason in ("event_rejected", "critical_event")
    }


@pytest.mark.parametrize(
    ("severity", "is_foreign", "is_critical"),
    [("critical", False, True), ("high", False, False), ("critical", True, False)],
)
def test_incident_critical_classification_uses_owned_configured_type(
    recipients, severity, is_foreign, is_critical
):
    organization = OrganizationFactory() if is_foreign else recipients.organization
    terminal = member(organization, "supervisor")
    item = CatalogItemFactory(organization=organization, catalog__organization=organization)
    version = IncidentTypeVersion.objects.create(
        organization=organization,
        created_by=terminal.user,
        item=item,
        revision=1,
        code=item.code,
        label="Synthetic incident type",
        severity=severity,
        terminal=terminal,
        supervisor_sla_seconds=60,
        coordinator_sla_seconds=120,
    )
    event = source(
        recipients, type="incident.report", status="accepted", payload={"type_id": str(version.pk)}
    )

    assert generate(event.pk) == (3 if is_critical else 0)
    assert generate(event.pk) == 0
    if is_critical:
        assert set(Notification.objects.values_list("recipient_id", flat=True)) == {
            recipients.courier.pk,
            recipients.supervisor.pk,
            terminal.pk,
        }


def test_severe_shift_review_notifies_critical_without_creating_operational_incident(recipients):
    from incidents.models import Incident
    from shifts.models import MotorcycleBlockEvent

    event = source(recipients, type="shift.open", status="in_review")
    ReviewSourceSnapshot.objects.create(
        organization=event.organization,
        created_by=event.created_by,
        source_event=event,
        original_envelope=envelope_metadata(original_source_envelope(event)),
        sent_at=event.device_time,
        has_severe_observation=True,
    )

    assert generate(event.pk) == 4
    assert set(FieldEventNotification.objects.values_list("reason", flat=True)) == {
        "event_in_review",
        "critical_event",
    }
    assert not Incident.objects.exists()
    assert not MotorcycleBlockEvent.objects.exists()


def test_unknown_subject_notifies_only_courier_and_explicit_all_scope_supervisor(recipients):
    event = source(recipients)
    ReviewSubjectScope.objects.create(
        organization=event.organization,
        created_by=event.created_by,
        source_event=event,
        revision=2,
        is_resolved=False,
        contexts=[],
        proof={"kind": "synthetic_unresolved_subject"},
    )
    global_supervisor = member(recipients.organization, "supervisor")

    assert generate(event.pk) == 2
    assert set(Notification.objects.values_list("recipient_id", flat=True)) == {
        recipients.courier.pk,
        global_supervisor.pk,
    }


def test_transfer_notifications_require_one_grant_covering_the_complete_subject_vector(recipients):
    other_center = Center.objects.create(
        organization=recipients.organization, code="N49-TRANSFER", name="Synthetic destination"
    )
    other_quadrant = Quadrant.objects.create(
        organization=recipients.organization, center=other_center, code="N49-TRANSFER"
    )
    origin_scope = paired_scope(recipients.center, recipients.quadrant)
    destination_scope = paired_scope(other_center, other_quadrant)
    supervisor_profile = Profile.objects.get(
        organization=recipients.organization, slug="supervisor"
    )
    supervisor_profile.scope = origin_scope
    supervisor_profile.save(update_fields=["scope"])
    split = member(recipients.organization, "supervisor")
    supplemental = Profile.objects.create(
        organization=recipients.organization,
        slug="transfer-destination",
        label_es="Synthetic destination grant",
        label_en="Synthetic destination grant",
        scope=destination_scope,
        permission_codes=["notification.read", "review_item.read"],
    )
    split.profiles.add(supplemental)
    complete = member(recipients.organization, "coordinator")
    complete.profiles.add(supervisor_profile)
    event = source(recipients, type="transfer.dispatch", status="in_review")
    ReviewSubjectScope.objects.create(
        organization=event.organization,
        created_by=event.created_by,
        source_event=event,
        revision=2,
        is_resolved=True,
        contexts=[
            {"center_id": str(center.pk), "quadrant_id": str(quadrant.pk)}
            for center, quadrant in (
                (recipients.center, recipients.quadrant),
                (other_center, other_quadrant),
            )
        ],
        proof={"kind": "synthetic_transfer_subjects"},
    )

    assert generate(event.pk) == 2
    assert set(Notification.objects.values_list("recipient_id", flat=True)) == {
        recipients.courier.pk,
        complete.pk,
    }
    assert not Notification.objects.filter(recipient=split).exists()


def test_noncritical_in_app_preference_keeps_critical_channel_mandatory(recipients):
    for revision, enabled in ((1, True), (2, False)):
        PreferenceVersion.objects.create(
            organization=recipients.organization,
            recipient=recipients.supervisor,
            created_by=recipients.supervisor.user,
            kind="system",
            revision=revision,
            in_app=enabled,
            email=False,
        )
    review = source(recipients, status="in_review")

    assert generate(review.pk) == 1
    assert list(
        FieldEventNotification.objects.filter(field_event=review).values_list(
            "recipient_id", flat=True
        )
    ) == [recipients.courier.pk]
    critical = source(recipients, type="emergency.accident", status="accepted")
    assert generate(critical.pk) == 2
    assert list(
        Notification.objects.filter(recipient=recipients.supervisor).values_list("code", flat=True)
    ) == ["field.critical_event"]
    PreferenceVersion.objects.create(
        organization=recipients.organization,
        recipient=recipients.supervisor,
        created_by=recipients.supervisor.user,
        kind="system",
        revision=3,
        in_app=True,
        email=False,
    )
    restored = source(recipients, status="in_review")
    assert generate(restored.pk) == 2
    assert set(
        FieldEventNotification.objects.filter(field_event=restored).values_list(
            "recipient_id", flat=True
        )
    ) == {recipients.courier.pk, recipients.supervisor.pk}


def test_transfer_inbox_rechecks_the_entire_vector_after_second_context_is_revoked(recipients):
    other_center = Center.objects.create(
        organization=recipients.organization,
        code="N49-VECTOR",
        name="Synthetic transfer destination",
    )
    other_quadrant = Quadrant.objects.create(
        organization=recipients.organization, center=other_center, code="N49-VECTOR"
    )
    recipients.supervisor.scope = {
        "centers": {
            "mode": "selected",
            "ids": [str(recipients.center.pk), str(other_center.pk)],
        },
        "quadrants": {
            "mode": "selected",
            "ids": [str(recipients.quadrant.pk), str(other_quadrant.pk)],
        },
    }
    recipients.supervisor.save(update_fields=["scope"])
    event = source(recipients, type="transfer.dispatch", status="in_review")
    ReviewSubjectScope.objects.create(
        organization=event.organization,
        created_by=event.created_by,
        source_event=event,
        revision=2,
        is_resolved=True,
        contexts=[
            {"center_id": str(center.pk), "quadrant_id": str(quadrant.pk)}
            for center, quadrant in (
                (recipients.center, recipients.quadrant),
                (other_center, other_quadrant),
            )
        ],
        proof={"kind": "synthetic_transfer_subjects"},
    )
    assert generate(event.pk) == 2
    notice = Notification.objects.get(recipient=recipients.supervisor)
    recipients.supervisor.scope = paired_scope(recipients.center, recipients.quadrant)
    recipients.supervisor.save(update_fields=["scope"])
    client = APIClient()
    client.force_authenticate(recipients.supervisor.user)

    page = client.get(BASE)
    assert page.status_code == 200
    assert page.data["results"] == []
    assert page.data["unread_total"] == 0
    assert client.post(f"{BASE}{notice.pk}/read/").status_code == 404
    assert not NotificationRead.objects.filter(notification=notice).exists()


@pytest.mark.parametrize(("severity", "status"), [("critical", "accepted"), ("high", "in_review")])
def test_only_critical_incident_uses_named_terminal_without_scoped_supervisor(
    recipients, severity, status
):
    recipients.supervisor.is_active = False
    recipients.supervisor.save(update_fields=["is_active"])
    terminal = member(recipients.organization, "warehouse")
    item = CatalogItemFactory(
        organization=recipients.organization, catalog__organization=recipients.organization
    )
    version = IncidentTypeVersion.objects.create(
        organization=recipients.organization,
        created_by=terminal.user,
        item=item,
        revision=1,
        code=item.code,
        label="Synthetic critical fallback",
        severity=severity,
        terminal=terminal,
        supervisor_sla_seconds=60,
        coordinator_sla_seconds=120,
    )
    event = source(
        recipients, type="incident.report", status=status, payload={"type_id": str(version.pk)}
    )

    expected = (recipients.courier, terminal) if severity == "critical" else (recipients.courier,)
    reason = "critical_event" if severity == "critical" else "event_in_review"
    assert generate(event.pk) == len(expected)
    assert set(FieldEventNotification.objects.values_list("recipient_id", "reason")) == {
        (recipient.pk, reason) for recipient in expected
    }


def test_terminal_without_supervisor_role_gets_critical_notice_only(recipients):
    recipients.supervisor.is_active = False
    recipients.supervisor.save(update_fields=["is_active"])
    terminal = member(recipients.organization, "warehouse")
    item = CatalogItemFactory(
        organization=recipients.organization, catalog__organization=recipients.organization
    )
    version = IncidentTypeVersion.objects.create(
        organization=recipients.organization,
        created_by=terminal.user,
        item=item,
        revision=1,
        code=item.code,
        label="Synthetic critical fallback",
        severity="critical",
        terminal=terminal,
        supervisor_sla_seconds=60,
        coordinator_sla_seconds=120,
    )
    event = source(
        recipients,
        type="incident.report",
        status="in_review",
        payload={"type_id": str(version.pk)},
    )

    generate(event.pk)

    assert set(
        FieldEventNotification.objects.filter(recipient=terminal).values_list("reason", flat=True)
    ) == {"critical_event"}


def test_author_supervisor_role_does_not_suppress_critical_terminal_outside_author_scope(
    recipients,
):
    recipients.supervisor.is_active = False
    recipients.supervisor.save(update_fields=["is_active"])
    recipients.courier.profiles.add(
        Profile.objects.get(organization=recipients.organization, slug="supervisor")
    )
    recipients.courier.scope = paired_scope(recipients.center, recipients.quadrant)
    recipients.courier.save(update_fields=["scope"])
    other_center = Center.objects.create(
        organization=recipients.organization, code="N49-DUTY", name="Synthetic outside center"
    )
    other_quadrant = Quadrant.objects.create(
        organization=recipients.organization, center=other_center, code="N49-DUTY"
    )
    terminal = member(recipients.organization, "warehouse")
    item = CatalogItemFactory(
        organization=recipients.organization, catalog__organization=recipients.organization
    )
    version = IncidentTypeVersion.objects.create(
        organization=recipients.organization,
        created_by=terminal.user,
        item=item,
        revision=1,
        code=item.code,
        label="Synthetic out-of-scope critical fallback",
        severity="critical",
        terminal=terminal,
        supervisor_sla_seconds=60,
        coordinator_sla_seconds=120,
    )
    event = source(recipients, type="incident.report", payload={"type_id": str(version.pk)})
    ReviewSubjectScope.objects.create(
        organization=event.organization,
        created_by=event.created_by,
        source_event=event,
        revision=2,
        is_resolved=True,
        contexts=[{"center_id": str(other_center.pk), "quadrant_id": str(other_quadrant.pk)}],
        proof={"kind": "synthetic_outside_subject"},
    )

    # The courier gets both reasons; the terminal is a critical-only backup (#424).
    assert generate(event.pk) == 3
    assert set(FieldEventNotification.objects.values_list("recipient_id", flat=True)) == {
        recipients.courier.pk,
        terminal.pk,
    }
    assert set(
        FieldEventNotification.objects.filter(recipient=terminal).values_list("reason", flat=True)
    ) == {"critical_event"}


def test_courier_without_active_supervisor_keeps_own_notification(recipients):
    recipients.supervisor.is_active = False
    recipients.supervisor.save(update_fields=["is_active"])
    event = source(recipients)

    assert generate(event.pk) == 1
    assert Notification.objects.get().recipient_id == recipients.courier.pk


def test_generated_inbox_reuses_cursor_and_read_receipts_without_exposing_payload(recipients):
    for status in ("rejected", "in_review", "rejected"):
        generate(source(recipients, status=status).pk)
    client = APIClient()
    client.force_authenticate(recipients.courier.user)

    first = client.get(BASE, {"page_size": 1})
    assert first.status_code == 200
    first_row = first.data["results"][0]
    assert first_row["code"] in {"field.event_rejected", "field.event_in_review"}
    assert "synthetic field observation" not in str(first.data)
    assert client.post(f"{BASE}{first_row['id']}/read/").status_code == 204
    receipt = NotificationRead.objects.get(notification_id=first_row["id"])
    assert client.post(f"{BASE}{first_row['id']}/read/").status_code == 204
    assert NotificationRead.objects.get(notification_id=first_row["id"]).pk == receipt.pk
    seen = [first_row["id"]]
    next_url = first.data["next"]
    while next_url:
        response = client.get(next_url)
        assert response.status_code == 200
        seen.extend(row["id"] for row in response.data["results"])
        next_url = response.data["next"]
    assert len(seen) == len(set(seen)) == 3
    assert client.get(BASE).data["unread_total"] == 2


def test_recipient_scope_revocation_hides_generated_row_and_denies_marking(recipients):
    generate(source(recipients).pk)
    notification = Notification.objects.get(recipient=recipients.supervisor)
    other_quadrant = Quadrant.objects.create(
        organization=recipients.organization, center=recipients.center, code="N49-REVOKED"
    )
    recipients.supervisor.scope = paired_scope(recipients.center, other_quadrant)
    recipients.supervisor.save(update_fields=["scope"])
    client = APIClient()
    client.force_authenticate(recipients.supervisor.user)

    response = client.get(BASE)
    assert response.status_code == 200
    assert response.data["results"] == []
    assert response.data["unread_total"] == 0
    assert client.post(f"{BASE}{notification.pk}/read/").status_code == 404
    assert not NotificationRead.objects.filter(notification=notification).exists()


def _scope_queries(identifier):
    with CaptureQueriesContext(connection) as captured:
        generate(identifier)
    # Per-owner feed locks/sequences and write volume are expected; authority reads are batched.
    return [
        query["sql"]
        for query in captured.captured_queries
        if query["sql"].startswith("SELECT")
        and 'FROM "organizations_membership"' in query["sql"]
        and "FOR UPDATE" not in query["sql"]
    ]


def test_generation_scope_reads_are_bounded_for_two_and_ten_recipients(recipients):
    small = _scope_queries(source(recipients).pk)
    for _ in range(8):
        member(
            recipients.organization,
            "supervisor",
            paired_scope(recipients.center, recipients.quadrant),
        )
    large = _scope_queries(source(recipients).pk)

    assert 0 < len(small) == len(large) <= 3
    assert FieldEventNotification.objects.count() == 12


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("winner", ["generation", "read"])
def test_generation_and_read_marking_serialize_both_winner_orders(recipients, monkeypatch, winner):
    from notifications import field_events, services

    generate(source(recipients).pk)
    next_event = source(recipients)
    acquired, release = Event(), Event()
    if winner == "generation":
        original = field_events.lock_courier_batches

        def hold_courier(context):
            original(context)
            if context.user.pk == recipients.courier.user_id:
                acquired.set()
                assert release.wait(10), "Test did not release generation's real courier lock."

        monkeypatch.setattr(field_events, "lock_courier_batches", hold_courier)
    else:
        original = services.lock_inbox_member

        def hold_member(recipient):
            locked = original(recipient)
            acquired.set()
            assert release.wait(10), "Test did not release read's real owner lock."
            return locked

        monkeypatch.setattr(services, "lock_inbox_member", hold_member)

    def run_winner():
        close_old_connections()
        try:
            if winner == "generation":
                return generate(next_event.pk)
            return mark_all_read(recipients.courier)
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=1) as executor:
        winning_operation = executor.submit(run_winner)
        losing_operation = (
            partial(mark_all_read, recipients.courier)
            if winner == "generation"
            else partial(generate, next_event.pk)
        )
        try:
            assert acquired.wait(10), "Winner did not reach its observable real lock."
            with pytest.raises(SyncInProgressError):
                losing_operation()
        finally:
            release.set()
        winning_operation.result(timeout=10)
    monkeypatch.undo()
    if winner == "generation":
        mark_all_read(recipients.courier)
    else:
        assert generate(next_event.pk) == 2

    notices = Notification.objects.filter(recipient=recipients.courier)
    assert notices.count() == 2
    assert NotificationRead.objects.filter(notification__in=notices).count() == (
        2 if winner == "generation" else 1
    )
    assert generate(next_event.pk) == 0
