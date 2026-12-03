"""Recoverable post-commit field notices; no operational effects or external I/O."""

from dataclasses import dataclass
from datetime import datetime
from functools import partial
from typing import Any
from uuid import UUID

from django.db import OperationalError, connection, transaction

from field_sync.envelope import CourierContext
from field_sync.exceptions import SyncInProgressError
from field_sync.models import FieldEvent
from field_sync.selectors import captured_scope, membership_snapshots
from field_sync.services import (
    RETRYABLE_SQLSTATES,
    check_deferred_constraints_now,
    lock_courier_batches,
    set_batch_lock_timeout,
)
from incidents.models import IncidentTypeVersion
from notifications.codes import validate_message
from notifications.models import (
    FieldEventNotification,
    FieldNotificationGeneration,
    Notification,
    NotificationContext,
    PreferenceVersion,
)
from notifications.permissions import NOTIFICATION_READ
from notifications.producers import publish_changes
from notifications.selectors import usable_scope_grants
from organizations.models import Membership, Organization
from organizations.scope import EffectiveScope
from reviews.inspection import original_source_envelope
from reviews.models import ReviewItem, ReviewSourceSnapshot, ReviewSubjectScope
from reviews.scope import SubjectFacts, subject_allows, subject_facts, unresolved_scope_allows

CRITICAL_TYPES = ("emergency.accident", "release.record", "shift.open", "incident.report")


def get_generation_cutoff() -> datetime | None:
    """Read deployment metadata without scanning or rewriting historical field events."""
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT started_at FROM notifications_field_notification_cutoff WHERE singleton"
        )
        row = cursor.fetchone()
    return None if row is None else row[0]


@dataclass(frozen=True)
class NoticeSource:
    event: FieldEvent
    subjects: SubjectFacts
    reasons: tuple[str, ...]
    review: ReviewItem | None
    terminal_id: UUID | None = None


def enqueue_field_event(event: FieldEvent) -> None:
    """A rolled-back source never reaches the broker; recovery covers lost enqueue calls."""
    from notifications.tasks import generate_field_event_notifications

    transaction.on_commit(
        partial(generate_field_event_notifications.delay, str(event.pk)), robust=True
    )


def source_subjects(event: FieldEvent) -> SubjectFacts:
    stored = ReviewSubjectScope.objects.filter(source_event=event).order_by("-revision").first()
    if stored is not None:
        kind = {
            "transfer.dispatch": "transfer",
            "transfer.receive": "transfer",
            "supplies.receive": "supply_assignment",
            "supplies.reconcile": "supply_assignment",
        }.get(event.type, "")
        return SubjectFacts(stored.is_resolved, tuple(stored.contexts), resource_kind=kind)
    try:
        return subject_facts(event.organization, original_source_envelope(event))
    except ValueError:
        return SubjectFacts()


def _incident_type(event: FieldEvent) -> IncidentTypeVersion | None:
    if event.type != "incident.report":
        return None
    try:
        identifier = UUID(str(event.payload.get("type_id")))
    except ValueError:
        return None
    return IncidentTypeVersion.objects.filter(
        organization=event.organization, pk=identifier
    ).first()


def _critical(event: FieldEvent, policy: IncidentTypeVersion | None) -> bool:
    if event.type == "emergency.accident":
        return True
    if event.type == "release.record":
        return event.status == "rejected" and event.status_params.get("severity") == "critical"
    if event.type == "shift.open":
        return ReviewSourceSnapshot.objects.filter(
            source_event=event, organization=event.organization, has_severe_observation=True
        ).exists()
    return event.type == "incident.report" and policy is not None and policy.severity == "critical"


def _source(event: FieldEvent) -> NoticeSource:
    review = ReviewItem.objects.filter(field_event=event, organization=event.organization).first()
    reasons = [] if review is None else [f"event_{review.kind}"]
    policy = _incident_type(event)
    if _critical(event, policy):
        reasons.append("critical_event")
    terminal_id = None if policy is None or "critical_event" not in reasons else policy.terminal_id
    if (
        "critical_event" in reasons
        and terminal_id is None
        and event.type in {"emergency.accident", "shift.open"}
    ):
        from incidents.selectors import latest_types

        code = (
            "emergency-accident"
            if event.type == "emergency.accident"
            else "motorcycle-severe-check"
        )
        terminal_id = (
            latest_types(event.organization)
            .filter(code=code, is_active=True)
            .values_list("terminal_id", flat=True)
            .first()
        )
    return NoticeSource(event, source_subjects(event), tuple(reasons), review, terminal_id)


def _allows(scope: EffectiveScope, source: NoticeSource, permission: str) -> bool:
    if source.subjects.resolved:
        return subject_allows(scope, permission, source.subjects)
    return unresolved_scope_allows(scope, permission)


def _recipient(member: Membership, source: NoticeSource) -> bool:
    scope = captured_scope(member)
    grants = usable_scope_grants(scope, NOTIFICATION_READ)
    if not grants:
        return False
    if member.user_id == source.event.created_by_id:
        return True
    if not _reasons(member, source):
        return False
    roles = _roles(member)
    if not roles & {"supervisor", "coordinator"} and member.pk != source.terminal_id:
        return False
    # The review permission is the existing scoped supervisory authority. An accepted
    # configured incident can instead use its incident read grant.
    can_read = _allows(scope, source, "review_item.read") or (
        source.review is None and _allows(scope, source, "incident.read")
    )
    inbox_scope = EffectiveScope(tuple((frozenset({NOTIFICATION_READ}), grant) for grant in grants))
    return can_read and _allows(inbox_scope, source, NOTIFICATION_READ)


def _roles(member: Membership) -> set[str]:
    return {profile["slug"] for profile in member.scope_profiles}  # type: ignore[attr-defined]


def _reasons(member: Membership, source: NoticeSource) -> tuple[str, ...]:
    # Only a supervisor follows every rejected/in_review notice. A coordinator, and the terminal
    # (duty manager, OP18 critical-only backup) when not also a supervisor, get critical events.
    if member.user_id != source.event.created_by_id and "supervisor" not in _roles(member):
        return tuple(reason for reason in source.reasons if reason == "critical_event")
    return source.reasons


def _members(source: NoticeSource) -> list[Membership]:
    members = [
        member
        for member in membership_snapshots(source.event.organization)
        if source.reasons and _recipient(member, source)
    ]
    has_supervisor = any(
        member.user_id != source.event.created_by_id and "supervisor" in _roles(member)
        for member in members
    )
    return [
        member
        for member in members
        if not has_supervisor
        or member.pk != source.terminal_id
        or bool(_roles(member) & {"supervisor", "coordinator"})
        or member.user_id == source.event.created_by_id
    ]


def email_eligible(member: Membership, event: FieldEvent) -> bool:
    """Reauthorize the actual subject vector immediately before generic email dispatch."""
    current = membership_snapshots(event.organization).filter(pk=member.pk).first()
    if current is None or current.user_id == event.created_by_id:
        return False
    source = _source(event)
    return "critical_event" in source.reasons and _recipient(current, source)


def generate(identifier: UUID) -> int:
    """Write notifications, identities, full scope vectors and phone deltas atomically.

    Global order: sorted courier TRY -> Organization NOWAIT NO KEY UPDATE -> sorted
    inbox memberships. No account locks or external I/O occur beneath these locks.
    """
    try:
        with transaction.atomic():
            set_batch_lock_timeout()
            result = _generate(identifier)
            check_deferred_constraints_now()
            return result
    except OperationalError as error:
        if getattr(error.__cause__, "sqlstate", None) in RETRYABLE_SQLSTATES:
            raise SyncInProgressError from None
        raise


def _generate(identifier: UUID) -> int:
    event = FieldEvent.objects.select_related("organization").filter(pk=identifier).first()
    if event is None or FieldNotificationGeneration.objects.filter(field_event=event).exists():
        return 0
    cutoff = get_generation_cutoff()
    if cutoff is None or event.created_at < cutoff:
        return 0
    source = _source(event)
    if not source.reasons:
        FieldNotificationGeneration.objects.get_or_create(
            field_event=event, defaults={"organization": event.organization}
        )
        return 0
    initial = _members(source)
    for member in sorted(initial, key=lambda member: str(member.user_id)):
        lock_courier_batches(CourierContext(event.organization, member.user))
    Organization.objects.select_for_update(nowait=True, no_key=True).get(pk=event.organization_id)
    if FieldNotificationGeneration.objects.filter(field_event=event).exists():
        return 0
    source = _source(event)
    members = _members(source)
    if {member.pk for member in members} != {member.pk for member in initial}:
        raise SyncInProgressError
    list(
        Membership.objects.select_for_update(of=("self",))
        .filter(pk__in=[member.pk for member in members])
        .order_by("pk")
    )
    count = _publish(source, members)
    FieldNotificationGeneration.objects.create(organization=event.organization, field_event=event)
    return count


def _notification(source: NoticeSource, member: Membership, reason: str) -> Notification:
    code = f"field.{reason}"
    params: dict[str, Any] = (
        {} if source.review is None else {"review_item_id": str(source.review.pk)}
    )
    context = source.subjects.contexts[0] if source.subjects.contexts else {}
    if member.user_id == source.event.created_by_id:
        context = {}
    return Notification(
        organization_id=source.event.organization_id,
        recipient=member,
        kind=validate_message(code, params),
        code=code,
        params=params,
        center_id=context.get("center_id"),
        quadrant_id=context.get("quadrant_id"),
        object_kind="" if source.review is None else "review_item",
        object_id=None if source.review is None else source.review.pk,
    )


def _publish(source: NoticeSource, members: list[Membership]) -> int:
    existing = set(
        FieldEventNotification.objects.filter(field_event=source.event).values_list(
            "recipient_id", "reason"
        )
    )
    disabled = {
        identifier
        for identifier, is_enabled in PreferenceVersion.objects.filter(
            organization_id=source.event.organization_id,
            recipient_id__in=[member.pk for member in members],
            kind="system",
        )
        .order_by("recipient_id", "-revision")
        .distinct("recipient_id")
        .values_list("recipient_id", "in_app")
        if not is_enabled
    }
    publications = [
        (member, reason, _notification(source, member, reason))
        for member in members
        for reason in _reasons(member, source)
        if (member.pk, reason) not in existing
        and (reason == "critical_event" or member.pk not in disabled)
    ]
    Notification.objects.bulk_create([row for _member, _reason, row in publications])
    FieldEventNotification.objects.bulk_create(
        [
            FieldEventNotification(
                organization_id=source.event.organization_id,
                field_event=source.event,
                recipient=member,
                reason=reason,
                notification=row,
                is_scope_resolved=source.subjects.resolved,
                requires_same_grant=source.event.type
                in {
                    "transfer.dispatch",
                    "transfer.receive",
                    "supplies.receive",
                    "supplies.reconcile",
                },
            )
            for member, reason, row in publications
        ]
    )
    NotificationContext.objects.bulk_create(
        [
            NotificationContext(
                organization_id=source.event.organization_id, notification=row, **context
            )
            for _member, _reason, row in publications
            for context in source.subjects.contexts
        ]
    )
    publish_changes([(member, row) for member, _reason, row in publications])
    for member, reason, row in publications:
        if reason == "critical_event" and member.user_id != source.event.created_by_id:
            _enqueue_email(row.pk)
    return len(publications)


def _enqueue_email(identifier: UUID) -> None:
    from notifications.tasks import send_critical_notification_email

    transaction.on_commit(
        partial(send_critical_notification_email.delay, str(identifier)), robust=True
    )
