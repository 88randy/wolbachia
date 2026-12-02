"""Owner and explicit paired-scope inbox projections."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, TypedDict, cast

from django.db.models import DateTimeField, Exists, F, OuterRef, Q, QuerySet, Subquery
from django_stubs_ext import WithAnnotations
from rest_framework.exceptions import PermissionDenied

from notifications.models import (
    Notification,
    NotificationContext,
    NotificationRead,
    PreferenceVersion,
)
from notifications.permissions import NOTIFICATION_READ
from organizations.models import Membership
from organizations.scope import EffectiveScope, WorkScope
from organizations.services import effective_scope


class InboxProjection(TypedDict):
    read_at: datetime | None


def own_field_source_filter() -> Q:
    """Only the actual source author may receive their verdict outside capture scope."""
    return Q(field_source__field_event__created_by_id=F("recipient__user_id"))


def own_operation_filter() -> Q:
    """A notice about the recipient's own object (shift, proposal) ignores center/quadrant bounds."""
    return Q(operation_source__is_owner=True)


def usable_scope_grants(effective: EffectiveScope, permission: str) -> tuple[WorkScope, ...]:
    """Scope none and empty selected deny, even for an inbox row without an object."""
    return tuple(
        scope
        for codes, scope in effective.grants
        if permission in codes
        and all(
            dimension["mode"] == "all"
            or (dimension["mode"] == "selected" and bool(dimension["ids"]))
            for dimension in (scope["centers"], scope["quadrants"])
        )
    )


def usable_grants(member: Membership, permission: str) -> tuple[WorkScope, ...]:
    grants = usable_scope_grants(effective_scope(member), permission)
    if not grants:
        raise PermissionDenied
    return grants


def inbox_rows(member: Membership) -> QuerySet[WithAnnotations[Notification, InboxProjection]]:
    """Every count, read action and page starts with the same owner/scope predicate."""
    allowed = Q(pk__in=[])
    lookups: tuple[tuple[Literal["centers", "quadrants"], str], ...] = (
        ("centers", "center_id"),
        ("quadrants", "quadrant_id"),
    )
    grants = usable_grants(member, NOTIFICATION_READ)
    for scope in grants:
        grant = Q(pk__isnull=False)
        for name, lookup in lookups:
            dimension = scope[name]
            if dimension["mode"] == "selected":
                grant &= Q(**{f"{lookup}__isnull": True}) | Q(**{f"{lookup}__in": dimension["ids"]})
        allowed |= grant
    read = NotificationRead.objects.filter(notification_id=OuterRef("pk"))
    effective = EffectiveScope(tuple((frozenset({NOTIFICATION_READ}), grant) for grant in grants))
    rows = filter_source_scope(
        Notification.objects.filter(
            organization_id=member.organization_id, recipient_id=member.pk
        ).filter(allowed | own_field_source_filter() | own_operation_filter()),
        effective,
    ).annotate(read_at=Subquery(read.values("created_at")[:1], output_field=DateTimeField()))
    return cast("QuerySet[WithAnnotations[Notification, InboxProjection]]", rows)


def _context_filter(scope: WorkScope) -> Q:
    centers, quadrants = scope["centers"], scope["quadrants"]
    allowed = Q(center_id__isnull=False)
    if centers["mode"] == "all":
        allowed |= Q(center_id__isnull=True, quadrant_id__isnull=True)
    else:
        allowed &= Q(center_id__in=centers["ids"])
    if quadrants["mode"] != "all":
        allowed &= Q(quadrant_id__isnull=True) | Q(quadrant_id__in=quadrants["ids"])
    return allowed


def filter_source_scope(
    rows: QuerySet[Notification], scope: EffectiveScope, permission: str = NOTIFICATION_READ
) -> QuerySet[Notification]:
    """A retained field source needs current authority over its complete subject vector."""
    contexts = NotificationContext.objects.filter(notification_id=OuterRef("pk"))
    grants = usable_scope_grants(scope, permission)
    covered = Q(pk__in=[])
    same_grant = Q(pk__in=[])
    for index, grant in enumerate(grants):
        permitted = _context_filter(grant)
        covered |= permitted
        name = f"_notification_uncovered_{index}"
        rows = rows.alias(**{name: Exists(contexts.exclude(permitted))})
        same_grant |= Q(**{name: False})
    rows = rows.alias(
        _notification_has_context=Exists(contexts),
        _notification_uncovered=Exists(contexts.exclude(covered)),
        _notification_missing_center=Exists(contexts.filter(center_id__isnull=True)),
    )
    unrestricted = any(
        grant["centers"]["mode"] == "all" and grant["quadrants"]["mode"] == "all"
        for grant in grants
    )
    unresolved = Q(field_source__is_scope_resolved=False)
    if not unrestricted:
        unresolved &= Q(recipient__user_id=F("field_source__field_event__created_by_id"))
    resolved = Q(field_source__is_scope_resolved=True, _notification_has_context=True)
    resolved &= Q(field_source__requires_same_grant=False, _notification_uncovered=False) | (
        Q(field_source__requires_same_grant=True, _notification_missing_center=False) & same_grant
    )
    own = own_field_source_filter() if grants else Q(pk__in=[])
    return rows.filter(Q(field_source__isnull=True) | own | unresolved | resolved)


def preference_rows(member: Membership) -> list[dict[str, Any]]:
    """Return policy and current stored values without writing defaults during GET."""
    from notifications.models import NotificationKind

    stored: dict[str, PreferenceVersion] = {}
    for row in PreferenceVersion.objects.filter(
        organization_id=member.organization_id, recipient=member
    ).order_by("kind", "-revision"):
        stored.setdefault(row.kind, row)
    return [_preference(kind, stored.get(kind)) for kind in NotificationKind.values]


def _preference(kind: str, row: PreferenceVersion | None) -> dict[str, Any]:
    required = kind == "critical"
    return {
        "kind": kind,
        "in_app": required or row is None or row.in_app,
        "email": required or (row is not None and row.email),
        "required_in_app": required,
        "required_email": required,
    }
