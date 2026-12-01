"""Render outside locks, then reauthorize the exact subject before retaining a receipt."""

import hashlib
from dataclasses import dataclass
from uuid import UUID

from django.db import DatabaseError, transaction
from rest_framework.exceptions import PermissionDenied

from core.exceptions import FieldValidationError
from field_sync.services import RETRYABLE_SQLSTATES, set_batch_lock_timeout
from organizations.exceptions import AdministrationBusyError
from organizations.models import Organization
from ovitraps.models import Bag
from reporting.models import LabelPrintReceipt
from reporting.pdf import LABEL_SIZES, TEMPLATE_VERSION, LabelContent, render_labels
from reporting.selectors import label_subject
from uploads.access import UploadActor, lock_actor


@dataclass(frozen=True)
class LabelOptions:
    quantity: int = 1
    paper: str = "label"


@dataclass(frozen=True)
class LabelTarget:
    kind: str
    identity: UUID


def request_label_pdf(actor: UploadActor, target: LabelTarget, options: LabelOptions) -> bytes:
    kind, identity = target.kind, target.identity
    if type(options.quantity) is not int or not 1 <= options.quantity <= 200:
        raise FieldValidationError("quantity", "invalid")
    if options.paper not in {"label", "letter"}:
        raise FieldValidationError("paper", "invalid_choice")
    subject = label_subject(actor, kind, identity)
    fields: tuple[tuple[str, str], ...] = ()
    if isinstance(subject, Bag):
        fields = (
            ("Papeleta presente", "Sí" if subject.reading.paddle_present else "No"),
            (
                "Tiene huevos",
                ""
                if subject.reading.has_eggs is None
                else "Sí"
                if subject.reading.has_eggs
                else "No",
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
            )
    except DatabaseError as error:
        if getattr(error.__cause__, "sqlstate", None) in RETRYABLE_SQLSTATES:
            raise AdministrationBusyError from error
        raise
    return artifact
