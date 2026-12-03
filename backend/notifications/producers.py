"""Recipient-owned inbox snapshots and atomic sequenced notification publications."""

from collections.abc import Iterable
from datetime import timedelta
from typing import Any, Literal

from django.db import connection
from django.db.models import Exists, Max, OuterRef, Q, QuerySet
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from accounts.models import DeviceSession
from core.snapshots import snapshot_hash
from field_sync.models import CourierChange
from field_sync.producers import BundleProducer, ProducerContext, register
from field_sync.services import advisory_key
from notifications.codes import CODE_KINDS
from notifications.models import Notification, NotificationKind, NotificationRead
from notifications.permissions import NOTIFICATION_READ
from notifications.references import safe_references
from notifications.selectors import (
    filter_source_scope,
    inbox_rows,
    own_field_source_filter,
    own_operation_filter,
    usable_scope_grants,
)
from notifications.serializers import NotificationObjectReferenceSerializer, NotificationSerializer
from organizations.models import Membership

NOTIFICATION_RECENT_DAYS = 30


class NotificationBundleSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=NotificationKind.choices)
    code = serializers.ChoiceField(choices=list(CODE_KINDS))
    params = serializers.DictField()
    created_at = serializers.DateTimeField()
    read_at = serializers.DateTimeField(allow_null=True)
    object_ref = NotificationObjectReferenceSerializer(allow_null=True)


def register_notification_producer() -> None:
    register(BundleProducer("notifications", 2, build_notifications, NotificationBundleSerializer))


def _scope_filter(ctx: ProducerContext, permission: str) -> Q:
    allowed = Q(pk__in=[])
    grants = usable_scope_grants(ctx.scope, permission)
    for scope in grants:
        grant = Q(pk__isnull=False)
        lookups: tuple[tuple[Literal["centers", "quadrants"], str], ...] = (
            ("centers", "center_id"),
            ("quadrants", "quadrant_id"),
        )
        for name, lookup in lookups:
            bound = scope[name]
            if bound["mode"] == "selected":
                grant &= Q(**{f"{lookup}__isnull": True}) | Q(**{f"{lookup}__in": bound["ids"]})
        allowed |= grant
    return allowed | own_field_source_filter() | own_operation_filter() if grants else allowed


def visible_notifications(ctx: ProducerContext) -> QuerySet[Notification]:
    """Filter current owner and both permissions in SQL, before any feed page limit."""
    rows: QuerySet[Notification] = Notification.objects.filter(
        organization=ctx.organization,
        recipient__organization=ctx.organization,
        recipient__user=ctx.user,
        recipient__is_active=True,
        recipient__user__is_active=True,
        recipient__organization__is_active=True,
    ).filter(_scope_filter(ctx, NOTIFICATION_READ), _scope_filter(ctx, ctx.permission))
    rows = filter_source_scope(rows, ctx.scope)
    return filter_source_scope(rows, ctx.scope, ctx.permission)


def project_rows(member: Membership, rows: Iterable[Notification]) -> list[dict[str, Any]]:
    """Batch real-object authorization for either HTTP or phone delivery."""
    page = list(rows)
    return list(
        NotificationSerializer(
            page,
            many=True,
            context={"member": member, "object_references": safe_references(page, member)},
        ).data
    )


def project_changes(ctx: ProducerContext, rows: list[CourierChange]) -> dict[str, dict[str, Any]]:
    identifiers = {row.resource_id for row in rows if row.kind == "notifications"}
    if not identifiers:
        return {}
    member = (
        Membership.objects.select_related("user", "organization")
        .filter(organization=ctx.organization, user=ctx.user, is_active=True)
        .first()
    )
    if member is None:
        return {}
    try:
        page = inbox_rows(member).filter(pk__in=identifiers)
    except PermissionDenied:
        return {}
    return {str(row["id"]): row for row in project_rows(member, page)}


def build_notifications(ctx: ProducerContext) -> list[dict[str, Any]]:
    identifiers = visible_notifications(ctx).values("pk")
    if not identifiers.exists():
        return []
    member = Membership.objects.select_related("user", "organization").get(
        organization=ctx.organization, user=ctx.user, is_active=True
    )
    recent_since = ctx.now - timedelta(days=NOTIFICATION_RECENT_DAYS)
    rows = list(
        inbox_rows(member)
        .filter(pk__in=identifiers)
        .filter(Q(read_at__isnull=True) | Q(created_at__gte=recent_since))
        .order_by("created_at", "id")
    )
    return [
        {
            **payload,
            "organization_id": str(row.organization_id),
            "center_id": None if row.center_id is None else str(row.center_id),
            "quadrant_id": None if row.quadrant_id is None else str(row.quadrant_id),
        }
        for row, payload in zip(rows, project_rows(member, rows), strict=True)
    ]


def _require_recipient_locks(items: list[tuple[Membership, Notification]]) -> None:
    if not connection.in_atomic_block:
        raise RuntimeError("Notification publication requires the recipient transaction locks.")
    with connection.cursor() as cursor:
        cursor.execute("SELECT current_setting('field_sync.courier_locks', true)")
        marker = cursor.fetchone()
    held = set((marker[0] or "").split(",")) if marker else set()
    if any(
        str(advisory_key("courier", member.organization_id, member.user_id)) not in held
        for member, _row in items
    ):
        raise RuntimeError("Notification publication requires every recipient courier lock.")


def publish_changes(items: list[tuple[Membership, Notification]]) -> None:
    """Append a bounded-query batch; callers hold all courier and inbox membership locks."""
    if not items:
        return
    if any(
        row.recipient_id != member.pk or row.organization_id != member.organization_id
        for member, row in items
    ):
        raise ValueError("A notification publication must belong to its recipient organization.")
    items = _phone_publications(items)
    if not items:
        return
    _require_recipient_locks(items)
    positions = {
        (row["organization_id"], row["courier_id"]): row["last"]
        for row in CourierChange.objects.filter(
            organization_id__in={member.organization_id for member, _row in items},
            courier_id__in={member.user_id for member, _row in items},
        )
        .values("organization_id", "courier_id")
        .annotate(last=Max("sequence"))
    }
    receipts = dict(
        NotificationRead.objects.filter(
            notification_id__in=[row.pk for _member, row in items]
        ).values_list("notification_id", "created_at")
    )
    changes = []
    for member, row in items:
        key = (member.organization_id, member.user_id)
        positions[key] = positions.get(key, 0) + 1
        payload = dict(
            NotificationBundleSerializer(
                {
                    "id": row.pk,
                    "kind": row.kind,
                    "code": row.code,
                    "params": {},
                    "created_at": row.created_at,
                    "read_at": receipts.get(row.pk),
                    "object_ref": None,
                }
            ).data
        )
        changes.append(
            CourierChange(
                organization_id=member.organization_id,
                courier_id=member.user_id,
                created_by_id=member.user_id,
                sequence=positions[key],
                kind="notifications",
                resource_type="notification",
                resource_id=str(row.pk),
                resource_version=snapshot_hash(payload),
                scope={
                    "center_id": None if row.center_id is None else str(row.center_id),
                    "quadrant_id": None if row.quadrant_id is None else str(row.quadrant_id),
                },
                action="upsert",
                payload=payload,
            )
        )
    CourierChange.objects.bulk_create(changes)


def _phone_publications(
    items: list[tuple[Membership, Notification]],
) -> list[tuple[Membership, Notification]]:
    """Keep notices of recipients with an active phone session (same definition as revocation).

    The caller holds every recipient courier lock and `start_device_session` takes the same lock,
    so a login either commits before this check (the notice is published as a change) or starts
    after the notice committed (its first bootstrap reads it): never lost in between.
    """
    phones = DeviceSession.objects.filter(
        organization_id=OuterRef("organization_id"),
        user_id=OuterRef("recipient__user_id"),
        revoked_at__isnull=True,
        end_basis="",
        dissociated_at__isnull=True,
        device__organization_id=OuterRef("organization_id"),
        device__is_revoked=False,
    )
    identifiers = set(
        Notification.objects.filter(pk__in=[row.pk for _member, row in items])
        .filter(Q(field_source__isnull=False) | Q(operation_source__isnull=False))
        .filter(Exists(phones))
        .values_list("pk", flat=True)
    )
    return [(member, row) for member, row in items if row.pk in identifiers]


def publish_change(member: Membership, row: Notification) -> None:
    publish_changes([(member, row)])
