"""Append-only transport, immutable byte receipts and one authorized evidence parent."""

import uuid
from typing import Any

from django.conf import settings
from django.db import models

from core.exceptions import FieldValidationError
from core.models import ImmutableMixin, OrgScopedModel
from uploads.limits import (
    CONTENT_TYPES,
    MAX_UPLOAD_BYTES,
    PDF_CONTENT_TYPE,
    PUBLIC_EGG_ANNOTATION,
)


class EvidenceRecord(ImmutableMixin, OrgScopedModel):
    class Meta(ImmutableMixin.Meta):
        abstract = True


class Upload(EvidenceRecord):
    purpose = models.CharField(
        max_length=32,
        default="",
        db_default="",
        choices=[
            ("", ""),
            ("egg_annotation", "egg_annotation"),
            (PUBLIC_EGG_ANNOTATION, PUBLIC_EGG_ANNOTATION),
        ],
    )
    public_id = models.UUIDField(default=uuid.uuid4)
    # Null only for anonymous public counting uploads (#458): no user can own or replay them.
    uploader = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="+"
    )
    device = models.ForeignKey(
        "accounts.Device", on_delete=models.PROTECT, null=True, related_name="+"
    )
    content_type = models.CharField(
        max_length=16, choices=[(value, value) for value in (*CONTENT_TYPES, "image/webp")]
    )
    size_bytes = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64)

    class Meta(EvidenceRecord.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "public_id"], name="upload_org_public_id"
            ),
            models.CheckConstraint(
                condition=models.Q(size_bytes__gte=1, size_bytes__lte=MAX_UPLOAD_BYTES),
                name="upload_bounded_size",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    purpose=PUBLIC_EGG_ANNOTATION, uploader__isnull=True, device__isnull=True
                )
                | (~models.Q(purpose=PUBLIC_EGG_ANNOTATION) & models.Q(uploader__isnull=False)),
                name="upload_anonymous_only_public",
            ),
        ]


class UploadLease(EvidenceRecord):
    upload = models.ForeignKey(Upload, on_delete=models.PROTECT, related_name="leases")
    revision = models.PositiveIntegerField()
    expires_at = models.DateTimeField()

    class Meta(EvidenceRecord.Meta):
        constraints = [
            models.UniqueConstraint(fields=["upload", "revision"], name="upload_lease_revision")
        ]


class UploadSource(EvidenceRecord):
    upload = models.OneToOneField(Upload, on_delete=models.PROTECT, related_name="source")
    lease = models.ForeignKey(UploadLease, on_delete=models.PROTECT, related_name="+")
    object_key = models.CharField(max_length=100)
    size_bytes = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64)


class UploadVerification(EvidenceRecord):
    upload = models.OneToOneField(Upload, on_delete=models.PROTECT, related_name="verification")
    source = models.OneToOneField(
        UploadSource, on_delete=models.PROTECT, related_name="verification"
    )
    object_key = models.CharField(max_length=100)
    size_bytes = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64)
    content_type = models.CharField(max_length=16)
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()


class UploadSanitizationFailure(EvidenceRecord):
    """One immutable rejection prevents repeated decoding of the same source bytes."""

    upload = models.OneToOneField(
        Upload, on_delete=models.PROTECT, related_name="sanitization_failure"
    )
    code = models.CharField(max_length=64)
    params = models.JSONField(default=dict)


class AttachmentLink(EvidenceRecord):
    # Parent resolution and completion already use the upload OneToOne index.
    egg_annotation = models.ForeignKey(
        "lab.EggAnnotation",
        null=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="attachments",
    )
    upload = models.OneToOneField(Upload, on_delete=models.PROTECT, related_name="attachment")
    field_event = models.ForeignKey(
        "field_sync.FieldEvent", null=True, on_delete=models.PROTECT, related_name="attachments"
    )
    fault = models.ForeignKey(
        "shifts.MotorcycleBlockEvent",
        null=True,
        on_delete=models.PROTECT,
        related_name="attachments",
    )
    incident = models.ForeignKey(
        "incidents.Incident", null=True, on_delete=models.PROTECT, related_name="attachments"
    )
    review_item = models.ForeignKey(
        "reviews.ReviewItem", null=True, on_delete=models.PROTECT, related_name="attachments"
    )
    transfer_event = models.ForeignKey(
        "inventory.TransferEvent", null=True, on_delete=models.PROTECT, related_name="attachments"
    )
    lab_rejection = models.ForeignKey(
        "lab.LabRejection", null=True, on_delete=models.PROTECT, related_name="attachments"
    )
    inventory_intent = models.ForeignKey(
        "inventory.InventoryIntent", null=True, on_delete=models.PROTECT, related_name="attachments"
    )
    certification = models.ForeignKey(
        "people.Certification", null=True, on_delete=models.PROTECT, related_name="attachments"
    )
    lab_paddle_command = models.ForeignKey(
        "lab.LabCommand", null=True, on_delete=models.PROTECT, related_name="paddle_attachments"
    )
    material_request = models.ForeignKey(
        "lab.MaterialRequest", null=True, on_delete=models.PROTECT, related_name="attachments"
    )

    def save(self, *args: Any, **kwargs: Any) -> None:  # noqa: ANN401
        # PDFs are official documents (unbound, consumed by permits), never parent evidence.
        # Public counting uploads stay private to their submission and its reviewers (#458).
        if self._state.adding and (
            self.upload.content_type == PDF_CONTENT_TYPE
            or self.upload.purpose == PUBLIC_EGG_ANNOTATION
        ):
            raise FieldValidationError("file", "upload_type_not_allowed")
        super().save(*args, **kwargs)

    class Meta(EvidenceRecord.Meta):
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(egg_annotation__isnull=True)
                    & (
                        models.Q(
                            material_request__isnull=True,
                            field_event__isnull=False,
                            certification__isnull=True,
                            inventory_intent__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=False,
                            certification__isnull=True,
                            inventory_intent__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=False,
                            certification__isnull=True,
                            inventory_intent__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=False,
                            certification__isnull=True,
                            inventory_intent__isnull=True,
                            transfer_event__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=False,
                            certification__isnull=True,
                            inventory_intent__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=False,
                            certification__isnull=True,
                            inventory_intent__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=True,
                            inventory_intent__isnull=False,
                            certification__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_paddle_command__isnull=True,
                            lab_rejection__isnull=True,
                            inventory_intent__isnull=True,
                            certification__isnull=False,
                        )
                        | models.Q(
                            material_request__isnull=True,
                            lab_paddle_command__isnull=False,
                            certification__isnull=True,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_rejection__isnull=True,
                            inventory_intent__isnull=True,
                        )
                        | models.Q(
                            material_request__isnull=False,
                            field_event__isnull=True,
                            fault__isnull=True,
                            incident__isnull=True,
                            review_item__isnull=True,
                            transfer_event__isnull=True,
                            lab_rejection__isnull=True,
                            inventory_intent__isnull=True,
                            certification__isnull=True,
                            lab_paddle_command__isnull=True,
                        )
                    )
                    | models.Q(
                        egg_annotation__isnull=False,
                        material_request__isnull=True,
                        field_event__isnull=True,
                        fault__isnull=True,
                        incident__isnull=True,
                        review_item__isnull=True,
                        transfer_event__isnull=True,
                        lab_rejection__isnull=True,
                        inventory_intent__isnull=True,
                        certification__isnull=True,
                        lab_paddle_command__isnull=True,
                    )
                ),
                name="attachment_exactly_one_parent",
            )
        ]
