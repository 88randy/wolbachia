"""Operation notices (#444): shift decisions and replies, relocations, permit suspension and
silent phones. Every producer is idempotent per (code, source, recipient); recipients are the
object's owner (delivered whatever their scope) or the members whose captured grants cover it.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import TYPE_CHECKING
from uuid import UUID

from django.db.models import Exists, OuterRef

from field_sync.selectors import captured_scope, membership_snapshots
from notifications.models import Notification, OperationNotification
from notifications.services import NotificationDraft, delivery_transaction, publish_notification
from organizations.models import Membership, Organization

if TYPE_CHECKING:
    from ovitraps.lifecycle.models import RelocationProposal
    from privacy.models import ExportJob
    from releases.models import PermitSuspension
    from reviews.models import ShiftDecision, ShiftObservationReply


@dataclass(frozen=True)
class Notice:
    code: str
    source_key: str
    params: dict[str, object]
    object_kind: str
    object_id: UUID
    center_id: UUID | None = None
    quadrant_id: UUID | None = None
    is_owner: bool = False


def deliver(notice: Notice, recipient: Membership) -> Notification | None:
    """Publish once per (code, source_key, recipient); a replay returns None."""
    from notifications.producers import publish_change

    with delivery_transaction(recipient) as locked:
        if OperationNotification.objects.filter(
            organization_id=locked.organization_id,
            code=notice.code,
            source_key=notice.source_key,
            recipient=locked,
        ).exists():
            return None
        row = publish_notification(
            NotificationDraft(
                recipient=locked,
                code=notice.code,
                params=notice.params,
                center_id=notice.center_id,
                quadrant_id=notice.quadrant_id,
                object_kind=notice.object_kind,
                object_id=notice.object_id,
            )
        )
        OperationNotification.objects.create(
            organization_id=locked.organization_id,
            created_by=locked.user,
            code=notice.code,
            source_key=notice.source_key,
            recipient=locked,
            is_owner=notice.is_owner,
            notification=row,
        )
        publish_change(locked, row)
        return row


def member_of(organization: Organization, user_id: UUID | str | None) -> Membership | None:
    if user_id is None:
        return None
    return Membership.objects.filter(
        organization=organization,
        user_id=user_id,
        is_active=True,
        user__is_active=True,
        organization__is_active=True,
    ).first()


def members_allowed(
    organization: Organization,
    permissions: Iterable[str],
    context: tuple[UUID | None, UUID | None],
) -> list[Membership]:
    """Active members one of whose profiles grants any permission over the context (one query)."""
    center_id, quadrant_id = context
    center = None if center_id is None else str(center_id)
    quadrant = None if quadrant_id is None else str(quadrant_id)
    codes = tuple(permissions)
    return [
        member
        for member in membership_snapshots(organization)
        if any(captured_scope(member).allows(code, center, quadrant) for code in codes)
    ]


def _shift_notice(code: str, shift_id: UUID, decision_id: UUID) -> Notice:
    return Notice(
        code=code,
        source_key=str(decision_id),
        params={"shift_id": str(shift_id), "decision_id": str(decision_id)},
        object_kind="shift",
        object_id=shift_id,
    )


def notify_shift_decision(decision: ShiftDecision) -> None:
    """`shift.observed` / `shift.approved` go to the shift's courier, whatever their scope."""
    shift = decision.shift
    member = member_of(decision.organization, shift.courier_id)
    if member is None:
        return
    code = "shift.observed" if decision.kind == "observe" else "shift.approved"
    deliver(replace(_shift_notice(code, shift.pk, decision.pk), is_owner=True), member)


def notify_reply_received(reply: ShiftObservationReply) -> None:
    """`shift.reply_received` goes to the supervisor who observed [ASSUMPTION], with the shift's
    center so their current scope still bounds it."""
    decision = reply.decision
    member = member_of(reply.organization, decision.created_by_id)
    motorcycle = reply.shift.motorcycle
    if member is None:
        return
    notice = replace(
        _shift_notice("shift.reply_received", reply.shift_id, decision.pk),
        source_key=str(reply.pk),
        center_id=motorcycle.center_id,
    )
    deliver(notice, member)


def notify_relocation_pending(proposal: RelocationProposal) -> None:
    from ovitraps.permissions import RELOCATION_DECIDE

    quadrant = proposal.ovitrap.sampling_point.block.quadrant
    notice = Notice(
        code="relocation.pending",
        source_key=str(proposal.pk),
        params={"proposal_id": str(proposal.pk)},
        object_kind="relocation",
        object_id=proposal.pk,
        center_id=quadrant.center_id,
        quadrant_id=quadrant.pk,
    )
    for member in members_allowed(
        proposal.organization, (RELOCATION_DECIDE,), (quadrant.center_id, quadrant.pk)
    ):
        deliver(notice, member)


def notify_relocation_decided(proposal: RelocationProposal) -> None:
    member = member_of(proposal.organization, proposal.created_by_id)
    if member is None:
        return
    deliver(
        Notice(
            code="relocation.decided",
            source_key=str(proposal.pk),
            params={"proposal_id": str(proposal.pk)},
            object_kind="relocation",
            object_id=proposal.pk,
            is_owner=True,
        ),
        member,
    )


def notify_permit_suspended(suspension: PermitSuspension, recipients: list[Membership]) -> None:
    """The recipients are the ones decision 171 already recorded for this suspension."""
    permit = suspension.permit
    notice = Notice(
        code="permit.suspended",
        source_key=str(suspension.pk),
        params={"permit_id": str(permit.pk)},
        object_kind="permit",
        object_id=permit.pk,
        center_id=permit.center_id,
        quadrant_id=permit.quadrant_id,
    )
    for member in recipients:
        deliver(notice, member)


def notify_export_finished(job: ExportJob) -> None:
    """`export.ready` / `export.failed` go only to the requester, whatever their scope."""
    from django.core.exceptions import PermissionDenied

    from privacy.export_jobs import require_export_authority
    from uploads.access import UploadActor

    member = member_of(job.organization, job.created_by_id)
    if member is None or job.status not in ("ready", "failed"):
        return
    try:  # A requester who lost `export.run` between job and notice hears nothing.
        require_export_authority(UploadActor(member.user, member.organization))
    except PermissionDenied:
        return
    deliver(
        Notice(
            code=f"export.{job.status}",
            source_key=str(job.pk),
            params={"job_id": str(job.pk)},
            object_kind="export_job",
            object_id=job.pk,
            is_owner=True,
        ),
        member,
    )


def notify_device_not_uploading(organization: Organization, device_id: UUID, window: str) -> int:
    """Scoped supervisors with `device.read`; one notice per device and threshold window."""
    from accounts.permissions import DEVICE_READ

    notice = Notice(
        code="device.not_uploading",
        source_key=f"{device_id}:{window}",
        params={"device_id": str(device_id)},
        object_kind="device",
        object_id=device_id,
    )
    sent = 0
    for member in members_allowed(organization, (DEVICE_READ,), (None, None)):
        sent += deliver(notice, member) is not None
    return sent


# Used only while the organization has no value for the rule parameter (seeded to the same 24 h).
DEFAULT_NOT_UPLOADING_MINUTES = 1440
NOT_UPLOADING_PARAMETER = "device_not_uploading_minutes"


def notify_silent_devices(now: datetime) -> int:
    """One pass over every organization: a device whose last sign of life is older than the rule
    threshold, still held by a live session and not revoked, notifies once per elapsed threshold
    window. Revoked or dissociated (no live session) devices never do."""
    from accounts.models import Device, DeviceSession
    from rules.selectors import get_values_in_force

    sent = 0
    for organization in Organization.objects.filter(is_active=True):
        minutes = get_values_in_force(organization, now).get(NOT_UPLOADING_PARAMETER)
        threshold = timedelta(minutes=int(minutes or DEFAULT_NOT_UPLOADING_MINUTES))
        live = DeviceSession.objects.filter(
            device_id=OuterRef("pk"),
            user__isnull=False,
            dissociated_at__isnull=True,
            revoked_at__isnull=True,
            ended_at__isnull=True,
        )
        devices = Device.objects.filter(
            organization=organization, is_revoked=False, last_seen_at__lt=now - threshold
        ).filter(Exists(live))
        for device_id, seen_at in devices.values_list("pk", "last_seen_at"):
            if seen_at is None:
                continue
            window = int((now - seen_at) // threshold)
            sent += notify_device_not_uploading(
                organization, device_id, f"{int(seen_at.timestamp())}:{window}"
            )
    return sent
