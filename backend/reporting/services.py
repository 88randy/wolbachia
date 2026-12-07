"""Render outside locks, then reauthorize the exact subject before retaining a receipt."""

import hashlib
from dataclasses import dataclass
from uuid import UUID

from django.db import DatabaseError, transaction
from rest_framework.exceptions import PermissionDenied

from catalogs.models import CatalogItem
from core.exceptions import FieldValidationError
from core.models import OTHER_ITEM_CODE
from core.void_reason import validate_void_reason
from field_sync.services import RETRYABLE_SQLSTATES, set_batch_lock_timeout
from organizations.exceptions import AdministrationBusyError
from organizations.models import Organization
from ovitraps.models import Bag
from reporting import copy
from reporting.exceptions import LabelReprintReasonRequiredError
from reporting.label_state import has_receipt
from reporting.models import LabelPrintReceipt
from reporting.pdf import LABEL_SIZES, TEMPLATE_VERSION, LabelContent, render_labels
from reporting.selectors import label_subject
from uploads.access import UploadActor, lock_actor


@dataclass(frozen=True)
class LabelOptions:
    quantity: int = 1
    paper: str = "label"
    reason: str = ""
    reason_text: str = ""


@dataclass(frozen=True)
class LabelTarget:
    kind: str
    identity: UUID


def _yes_no(value: bool) -> str:
    return copy.YES if value else copy.NO


REPRINT_REASON_CATALOG = "label-reprint-reason"


def resolve_reprint_reason(
    organization_id: UUID, target: LabelTarget, options: LabelOptions
) -> tuple[str | None, str]:
    """The catalog code and cleaned text to retain; a reprint (an earlier receipt) needs both."""
    if not options.reason:
        if options.reason_text:
            raise FieldValidationError("reason", "required")
        if has_receipt(organization_id, target.kind, target.identity):
            raise LabelReprintReasonRequiredError
        return None, ""
    item = CatalogItem.objects.filter(
        organization_id=organization_id,
        catalog__organization_id=organization_id,
        catalog__slug=REPRINT_REASON_CATALOG,
        code=options.reason,
        is_active=True,
    ).first()
    if item is None:
        raise FieldValidationError("reason", "label_reprint_reason_unknown")
    text = validate_void_reason(
        options.reason_text, "reason_text", enforce_minimum=item.code == OTHER_ITEM_CODE
    )
    return item.code, text


def request_label_pdf(actor: UploadActor, target: LabelTarget, options: LabelOptions) -> bytes:
    kind, identity = target.kind, target.identity
    subject = label_subject(actor, kind, identity)
    resolve_reprint_reason(actor.organization.pk, target, options)
    fields: tuple[tuple[str, str], ...] = ()
    if isinstance(subject, Bag):
        fields = (
            (copy.PADDLE_PRESENT, _yes_no(subject.reading.paddle_present)),
            (
                copy.HAS_EGGS,
                "" if subject.reading.has_eggs is None else _yes_no(subject.reading.has_eggs),
            ),
        )
    organization = Organization.objects.get(pk=actor.organization.pk)
    content = LabelContent(
        kind=kind,
        qr_uuid=identity,
        code=subject.code,
        organization_name=organization.name,
        phone=organization.label_phone,
        logo=bytes(organization.logo_content or b""),
        fields=fields,
    )
    artifact = render_labels(content, options.quantity, options.paper)
    try:
        with transaction.atomic():
            set_batch_lock_timeout()
            lock_actor(actor, nowait=False)
            current_org = Organization.objects.select_for_update(no_key=True).get(
                pk=organization.pk
            )
            if not current_org.is_active:
                raise PermissionDenied
            label_subject(actor, kind, identity)
            reason, reason_text = resolve_reprint_reason(current_org.pk, target, options)
            width, height = LABEL_SIZES[kind]
            LabelPrintReceipt.objects.create(
                organization=current_org,
                created_by=actor.user,
                resource_type=kind,
                resource_id=identity,
                code=content.code,
                template_version=TEMPLATE_VERSION,
                paper=options.paper,
                quantity=options.quantity,
                width_mm=width,
                height_mm=height,
                artifact_sha256=hashlib.sha256(artifact).hexdigest(),
                reason=reason,
                reason_text=reason_text,
            )
    except DatabaseError as error:
        if getattr(error.__cause__, "sqlstate", None) in RETRYABLE_SQLSTATES:
            raise AdministrationBusyError from error
        raise
    return artifact
