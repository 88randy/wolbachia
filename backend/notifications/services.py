"""Append-only inbox writes; membership lock serializes receipts and preference versions."""

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from uuid import UUID

from django.db import OperationalError, connection, transaction
from django.http import Http404

from core.exceptions import FieldValidationError
from notifications.codes import validate_message
from notifications.models import Notification, NotificationRead, PreferenceVersion
from notifications.permissions import PREFERENCE_UPDATE
from notifications.selectors import inbox_rows, preference_rows, usable_grants
from organizations.models import Membership

OBJECT_KINDS = (
    "",
    "incident",
    "motorcycle",
    "review_item",
    "shift",
    "relocation",
    "permit",
    "device",
    "export_job",
    "arco_request",
)


@dataclass(frozen=True)
class NotificationDraft:
    recipient: Membership
    code: str = "notification.system"
    params: dict[str, object] = field(default_factory=dict)
    center_id: UUID | None = None
    quadrant_id: UUID | None = None
    object_kind: str = ""
    object_id: UUID | None = None


@transaction.atomic
def publish_notification(draft: NotificationDraft) -> Notification:
    """Internal producer seam only: this records an inbox fact, never email delivery."""
    kind = validate_message(draft.code, draft.params)
    if draft.object_kind not in OBJECT_KINDS:
        raise FieldValidationError("object_kind", "invalid_choice")
    if bool(draft.object_kind) != (draft.object_id is not None):
        raise FieldValidationError("object_id", "invalid_reference")
    recipient = lock_inbox_member(draft.recipient)
    return Notification.objects.create(
        organization_id=recipient.organization_id,
        recipient=recipient,
        kind=kind,
        code=draft.code,
        params=draft.params,
        center_id=draft.center_id,
        quadrant_id=draft.quadrant_id,
        object_kind=draft.object_kind,
        object_id=draft.object_id,
    )


def lock_inbox_member(member: Membership) -> Membership:
    """Serialize all inbox timestamps and first-page cutoffs on the recipient row."""
    locked = (
        Membership.objects.select_for_update(of=("self",))
        .select_related("organization", "user")
        .get(pk=member.pk, user_id=member.user_id, organization_id=member.organization_id)
    )
    if not locked.is_active or not locked.user.is_active or not locked.organization.is_active:
        raise Http404
    return locked


def wait_for_pending_inbox_writers(member: Membership) -> Membership:
    """Block a first-page read until writers holding the recipient row commit (FOR SHARE).

    A reader needs the same guarantee as `lock_inbox_member` (its cutoff never precedes a
    receipt or notification still in flight) but never writes, so concurrent polls do not queue
    behind each other. Django has no FOR SHARE option, hence the fixed, parametrized statement.
    """
    quote = connection.ops.quote_name
    table = quote(Membership._meta.db_table)
    pk = quote("id")
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT 1 FROM {table} WHERE {pk} = %s FOR SHARE", [member.pk])  # noqa: S608
    # Authorization may have changed while waiting. Reload without the request scope cache,
    # just as the old exclusive inbox lock did before constructing the first-page cutoff.
    current = Membership.objects.select_related("organization", "user").get(
        pk=member.pk, user_id=member.user_id, organization_id=member.organization_id
    )
    if not current.is_active or not current.user.is_active or not current.organization.is_active:
        raise Http404
    return current


def _append_read(member: Membership, row: Notification) -> bool:
    _receipt, created = NotificationRead.objects.get_or_create(
        notification=row,
        defaults={"organization_id": member.organization_id, "created_by": member.user},
    )
    return created


def _lock_delivery_member(member: Membership) -> Membership:
    from field_sync.envelope import CourierContext
    from field_sync.services import lock_courier_batches

    lock_courier_batches(CourierContext(member.organization, member.user))
    return lock_inbox_member(member)


@contextmanager
def delivery_transaction(member: Membership) -> Iterator[Membership]:
    """Courier try-lock precedes the inbox row; contention never leaves a partial receipt."""
    from field_sync.exceptions import SyncInProgressError
    from field_sync.services import RETRYABLE_SQLSTATES, set_batch_lock_timeout

    try:
        with transaction.atomic():
            set_batch_lock_timeout()
            yield _lock_delivery_member(member)
    except OperationalError as error:
        if getattr(error.__cause__, "sqlstate", None) in RETRYABLE_SQLSTATES:
            raise SyncInProgressError from None
        raise


def mark_read(member: Membership, identifier: UUID) -> None:
    """Idempotent receipt: its first timestamp never moves on retries."""
    with delivery_transaction(member) as locked:
        row = inbox_rows(locked).filter(pk=identifier).first()
        if row is None:
            raise Http404
        if _append_read(locked, row):
            from notifications.producers import publish_change

            publish_change(locked, row)


def mark_all_read(member: Membership) -> None:
    """Read only this owner's currently visible rows; future arrivals remain unread."""
    with delivery_transaction(member) as locked:
        rows = list(inbox_rows(locked).filter(read_at__isnull=True))
        NotificationRead.objects.bulk_create(
            [
                NotificationRead(
                    organization_id=locked.organization_id, created_by=locked.user, notification=row
                )
                for row in rows
            ]
        )
        from notifications.producers import publish_changes

        publish_changes([(locked, row) for row in rows])


@transaction.atomic
def update_preferences(member: Membership, changes: list[dict[str, object]]) -> None:
    """Validate the whole patch before appending any version; no partial policy writes."""
    locked = lock_inbox_member(member)
    usable_grants(locked, PREFERENCE_UPDATE)
    current = {row["kind"]: row for row in preference_rows(locked)}
    for change in changes:
        kind = str(change["kind"])
        merged = current[kind] | change
        if kind == "critical" and (not merged["in_app"] or not merged["email"]):
            raise FieldValidationError("preferences", "required_channel")
    for change in changes:
        _append_preference(locked, current[str(change["kind"])], change)


def _append_preference(
    member: Membership, current: dict[str, object], change: dict[str, object]
) -> None:
    kind = str(change["kind"])
    in_app, email = (
        bool(change.get("in_app", current["in_app"])),
        bool(change.get("email", current["email"])),
    )
    if in_app == current["in_app"] and email == current["email"]:
        return
    last = (
        PreferenceVersion.objects.filter(recipient=member, kind=kind).order_by("-revision").first()
    )
    PreferenceVersion.objects.create(
        organization_id=member.organization_id,
        recipient=member,
        created_by=member.user,
        kind=kind,
        in_app=in_app,
        email=email,
        revision=1 if last is None else last.revision + 1,
    )
