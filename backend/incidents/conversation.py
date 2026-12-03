"""The courier's own incident conversation (#327): feed, comments, read cursor and receipts.

"Own" is authorship by the caller's Membership (one per user and organization): the human
report, its source FieldEvent, or the FieldEvent a review accepted into an incident. The
responsible owner (IncidentEvent.owner) is the supervisor chain and never defines it.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

from django.db import transaction
from django.db.models import Exists, OuterRef, Q, QuerySet
from django.http import Http404

from core.exceptions import FieldValidationError
from core.time import server_now
from incidents.models import Incident, IncidentEvent, IncidentReadCursor
from incidents.permissions import INCIDENT_READ
from incidents.selectors import scoped_incidents
from incidents.workspace_projection import display_label
from organizations.models import Membership

ROLE_PRIORITY = ("supervisor", "coordinator")


def own_incidents(member: Membership) -> QuerySet[Incident]:
    """Incidents the caller authored, within the current exact incident.read scope."""
    from reviews.decision_models import ReviewIncidentLink

    reviewed = ReviewIncidentLink.objects.filter(
        incident=OuterRef("pk"), review_item__field_event__created_by_id=member.user_id
    )
    return scoped_incidents(member, INCIDENT_READ).filter(
        Q(created_by_id=member.user_id)
        | Q(source_event__created_by_id=member.user_id)
        | Exists(reviewed)
    )


@dataclass
class FeedDetails:
    """Per-page related rows, loaded with a constant number of queries."""

    comments: dict[UUID, list[dict[str, Any]]] = field(default_factory=dict)
    cursors: dict[UUID, int] = field(default_factory=dict)
    receipts: dict[UUID, list[dict[str, Any]]] = field(default_factory=dict)


def feed_details(member: Membership, incidents: list[Incident]) -> FeedDetails:
    ids = [incident.pk for incident in incidents]
    details = FeedDetails(
        comments={pk: [] for pk in ids}, receipts={pk: [] for pk in ids}, cursors={}
    )
    events = list(
        IncidentEvent.objects.filter(incident_id__in=ids, action="comment")
        .select_related("comment_source__source_event")
        .order_by("incident_id", "revision")
    )
    authors = {
        row.user_id: display_label(row)
        for row in Membership.objects.filter(
            organization=member.organization,
            user_id__in={event.created_by_id for event in events if event.created_by_id},
        ).select_related("user")
    }
    for event in events:
        source = getattr(event, "comment_source", None)
        details.comments[event.incident_id].append(
            {
                "id": event.pk,
                "revision": event.revision,
                "text": event.text,
                "created_at": event.created_at,
                "device_time": source.source_event.device_time if source else None,
                "source_event_id": source.source_event_id if source else None,
                "author_is_me": event.created_by_id == member.user_id,
                "author_display": authors.get(event.created_by_id),
            }
        )
    details.cursors = dict(
        IncidentReadCursor.objects.filter(membership=member, incident_id__in=ids).values_list(
            "incident_id", "last_read_revision"
        )
    )
    details.receipts = delivery_receipts(member, incidents, details.receipts)
    return details


def _source_events(incidents: list[Incident]) -> dict[UUID, UUID]:
    """FieldEvent UUID -> incident UUID for direct sources and review-accepted sources."""
    from reviews.decision_models import ReviewIncidentLink

    sources = {
        incident.source_event_id: incident.pk for incident in incidents if incident.source_event_id
    }
    for incident_id, event_id in ReviewIncidentLink.objects.filter(
        incident_id__in=[incident.pk for incident in incidents]
    ).values_list("incident_id", "review_item__field_event_id"):
        sources.setdefault(event_id, incident_id)
    return sources


def delivery_receipts(
    member: Membership, incidents: list[Incident], receipts: dict[UUID, list[dict[str, Any]]]
) -> dict[UUID, list[dict[str, Any]]]:
    """Only real B-07 delivery rows: an inbox notice (delivered/read) and its last email try.

    Intent publication (`publication_state=outboxed`) and source ingestion are not receipts.
    The caller's own notice is not a delivery to someone else.
    """
    from notifications.models import FieldEventNotification

    sources = _source_events(incidents)
    terminals = {incident.pk: incident.type_version.terminal_id for incident in incidents}
    rows = (
        FieldEventNotification.objects.filter(
            organization=member.organization, field_event_id__in=list(sources)
        )
        .exclude(recipient__user_id=member.user_id)
        .select_related("notification__read_receipt")
        .prefetch_related("notification__email_attempts", "recipient__profiles")
        .order_by("created_at", "pk")
    )
    for row in rows:
        incident_id = sources[row.field_event_id]
        role = _role(row.recipient, terminals[incident_id])
        notice = row.notification
        read = getattr(notice, "read_receipt", None)
        receipts[incident_id].append(
            {
                "channel": "in_app",
                "recipient_role": role,
                "outcome": "read" if read else "delivered",
                "at": read.created_at if read else notice.created_at,
            }
        )
        attempts = sorted(notice.email_attempts.all(), key=lambda attempt: attempt.created_at)
        if attempts:
            receipts[incident_id].append(
                {
                    "channel": "email",
                    "recipient_role": role,
                    "outcome": attempts[-1].status,
                    "at": attempts[-1].created_at,
                }
            )
    return receipts


def _role(recipient: Membership, terminal_id: UUID) -> str:
    slugs = {profile.slug for profile in recipient.profiles.all() if profile.is_active}
    for role in ROLE_PRIORITY:
        if role in slugs:
            return role
    return "terminal" if recipient.pk == terminal_id else "other"


def advance_read_cursor(member: Membership, incident_id: UUID, revision: int) -> int:
    """Move the caller's cursor forward to a real comment; a stale (lower) value is a no-op."""
    incident = own_incidents(member).filter(pk=incident_id).first()
    if incident is None:
        raise Http404
    if not IncidentEvent.objects.filter(
        incident=incident, action="comment", revision=revision
    ).exists():
        raise FieldValidationError("last_read_revision", "unknown_comment")
    with transaction.atomic():
        cursor, _created = IncidentReadCursor.objects.get_or_create(
            membership=member,
            incident=incident,
            defaults={"organization": member.organization, "created_by": member.user},
        )
        # One conditional UPDATE keeps concurrent advances monotonic without a row lock.
        IncidentReadCursor.objects.filter(pk=cursor.pk, last_read_revision__lt=revision).update(
            last_read_revision=revision, updated_at=server_now()
        )
        return int(
            IncidentReadCursor.objects.filter(pk=cursor.pk)
            .values_list("last_read_revision", flat=True)
            .get()
        )
