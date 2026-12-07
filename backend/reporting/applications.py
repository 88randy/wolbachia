"""Confirm a printed label by scanning it (#454).

The first scan of a code after its latest print creates one immutable LabelApplication. A
repeated scan (same or another `client_uuid`) returns that first application: only the first
scan after the latest receipt counts. A scan with no receipt is `409 label_not_printed`.
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from django.db import DatabaseError, transaction

from core.exceptions import ClientUuidConflictError, FieldValidationError
from core.time import server_now
from field_sync.services import RETRYABLE_SQLSTATES, set_batch_lock_timeout
from organizations.exceptions import AdministrationBusyError
from organizations.models import Organization
from ovitraps.qr import parse_qr
from reporting.exceptions import LabelNotPrintedError
from reporting.label_state import latest_receipt
from reporting.models import LabelApplication
from reporting.selectors import label_subject
from uploads.access import UploadActor, lock_actor


@dataclass(frozen=True)
class ApplyLabel:
    client_uuid: UUID
    code: str
    device_time: datetime


@dataclass(frozen=True)
class ApplyOutcome:
    application: LabelApplication
    is_new: bool


def _target(code: str) -> tuple[str, UUID]:
    try:
        return parse_qr(code)
    except ValueError as error:
        raise FieldValidationError("code", "invalid_qr") from error


def _first_after_print(
    actor: UploadActor, command: ApplyLabel, target: tuple[str, UUID]
) -> ApplyOutcome:
    kind, identity = target
    subject = label_subject(actor, kind, identity)
    receipt = latest_receipt(actor.organization.pk, kind, identity)
    if receipt is None:
        raise LabelNotPrintedError
    existing = LabelApplication.objects.filter(receipt=receipt).first()
    if existing is not None:
        return ApplyOutcome(existing, False)
    created = LabelApplication.objects.create(
        organization=actor.organization,
        created_by=actor.user,
        client_uuid=command.client_uuid,
        resource_type=kind,
        resource_id=identity,
        code=subject.code,
        receipt=receipt,
        device_time=command.device_time,
        server_received_at=server_now(),
    )
    return ApplyOutcome(created, True)


def confirm_label(actor: UploadActor, command: ApplyLabel) -> ApplyOutcome:
    kind, identity = _target(command.code)
    try:
        with transaction.atomic():
            set_batch_lock_timeout()
            lock_actor(actor, nowait=False)
            # The same waiting lock as printing: a print and a scan see each other's receipts.
            Organization.objects.select_for_update(no_key=True).get(pk=actor.organization.pk)
            replay = LabelApplication.objects.filter(
                organization=actor.organization, client_uuid=command.client_uuid
            ).first()
            if replay is not None:
                if (replay.resource_type, replay.resource_id) != (kind, identity):
                    raise ClientUuidConflictError
                label_subject(actor, kind, identity)
                return ApplyOutcome(replay, False)
            return _first_after_print(actor, command, (kind, identity))
    except DatabaseError as error:
        if getattr(error.__cause__, "sqlstate", None) in RETRYABLE_SQLSTATES:
            raise AdministrationBusyError from error
        raise
