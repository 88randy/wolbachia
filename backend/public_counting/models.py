"""Public egg counting (#458): insert-only facts; current state is derived, never overwritten."""

import uuid

from django.db import models

from core.models import ImmutableMixin, OrgScopedModel

LOCALES = (("es-MX", "es-MX"), ("en", "en"))
OUTCOMES = (("accepted", "accepted"), ("rejected", "rejected"))
REJECTION_REASONS = ("not_egg_paddle", "poor_quality", "wrong_marks", "personal_data", "duplicate")
DECISION_REASONS = ("valid_annotation", *REJECTION_REASONS, "other")
EXPORT_SOURCES = (("lab", "lab"), ("public", "public"), ("both", "both"))


class PublicFact(ImmutableMixin, OrgScopedModel):
    class Meta(ImmutableMixin.Meta):
        abstract = True


class PublicCountingSettings(PublicFact):
    """Versioned switch: the newest row wins; off until an admin turns it on."""

    enabled = models.BooleanField(default=False)
    default_link_quota = models.PositiveIntegerField()

    class Meta(PublicFact.Meta):
        constraints = [
            models.CheckConstraint(
                condition=models.Q(default_link_quota__gte=1, created_by__isnull=False),
                name="public_counting_settings_valid",
            )
        ]


class ContributionLicenceVersion(PublicFact):
    """Organization-authored licence text; one row per version and locale (es-MX required)."""

    version = models.CharField(max_length=40)
    locale = models.CharField(max_length=5, choices=LOCALES)
    body = models.TextField()
    effective_from = models.DateTimeField()

    class Meta(PublicFact.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "version", "locale"], name="contribution_licence_once"
            )
        ]


class ContributionLink(PublicFact):
    code = models.CharField(max_length=16)
    # SHA-256 of a 256-bit random token; the token itself is never stored.
    token_hash = models.CharField(max_length=64, unique=True)
    label = models.CharField(max_length=120, blank=True)
    expires_at = models.DateTimeField()
    max_submissions = models.PositiveIntegerField()

    class Meta(PublicFact.Meta):
        constraints = [
            models.UniqueConstraint(fields=["organization", "code"], name="contribution_link_code"),
            models.CheckConstraint(
                condition=models.Q(max_submissions__gte=1, created_by__isnull=False),
                name="contribution_link_valid",
            ),
        ]


class ContributionLinkRevocation(PublicFact):
    link = models.OneToOneField(
        ContributionLink, on_delete=models.PROTECT, related_name="revocation"
    )
    reason_code = models.CharField(max_length=64)
    reason = models.TextField(blank=True)


class ContributionUpload(PublicFact):
    """An anonymous, sanitized upload bound to the link that admitted it."""

    link = models.ForeignKey(ContributionLink, on_delete=models.PROTECT, related_name="uploads")
    upload = models.OneToOneField(
        "uploads.Upload", on_delete=models.PROTECT, related_name="contribution"
    )


class PublicEggSubmission(PublicFact):
    public_id = models.UUIDField(default=uuid.uuid4, unique=True)
    link = models.ForeignKey(ContributionLink, on_delete=models.PROTECT, related_name="submissions")
    upload = models.OneToOneField(
        "uploads.Upload", on_delete=models.PROTECT, related_name="public_submission"
    )
    image_width = models.PositiveIntegerField()
    image_height = models.PositiveIntegerField()
    marks = models.JSONField()
    box_count = models.PositiveIntegerField()
    point_count = models.PositiveIntegerField()
    tool_version = models.CharField(max_length=64)
    elapsed_seconds = models.PositiveIntegerField(null=True)
    licence_version = models.CharField(max_length=40)
    client_submission_id = models.UUIDField()

    class Meta(PublicFact.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["link", "client_submission_id"], name="public_submission_once"
            ),
            models.CheckConstraint(
                condition=models.Q(image_width__gt=0, image_height__gt=0),
                name="public_submission_dimensions",
            ),
            models.CheckConstraint(
                condition=models.Q(box_count__lte=5000, point_count__lte=5000),
                name="public_submission_mark_limit",
            ),
        ]


class PublicSubmissionDecision(PublicFact):
    submission = models.ForeignKey(
        PublicEggSubmission, on_delete=models.PROTECT, related_name="decisions"
    )
    revision = models.PositiveIntegerField()
    outcome = models.CharField(max_length=8, choices=OUTCOMES)
    reason_code = models.CharField(max_length=32)
    reason = models.TextField(blank=True)

    class Meta(PublicFact.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["submission", "revision"], name="public_decision_revision"
            ),
            models.CheckConstraint(
                condition=models.Q(created_by__isnull=False), name="public_decision_author"
            ),
        ]


class PublicSubmissionDecisionVoid(PublicFact):
    decision = models.OneToOneField(
        PublicSubmissionDecision, on_delete=models.PROTECT, related_name="void"
    )
    revision = models.PositiveIntegerField()
    reason_code = models.CharField(max_length=64)
    reason = models.TextField(blank=True)

    class Meta(PublicFact.Meta):
        constraints = [
            models.CheckConstraint(
                condition=models.Q(created_by__isnull=False), name="public_decision_void_author"
            )
        ]


class PublicExportItem(PublicFact):
    """A W72 export's sealed selection of accepted public submissions."""

    export = models.ForeignKey(
        "lab.EggAnnotationExport", on_delete=models.PROTECT, related_name="public_items"
    )
    submission = models.ForeignKey(
        PublicEggSubmission, on_delete=models.PROTECT, related_name="export_items"
    )

    class Meta(PublicFact.Meta):
        constraints = [
            models.UniqueConstraint(fields=["export", "submission"], name="public_export_item_once")
        ]
