"""Minimal B-24 transfer facts; protected personal values remain in their owner."""

from django.conf import settings
from django.db import models
from django.db.models.functions import Lower

from core.models import ImmutableMixin, OrgScopedModel


class TransferFact(ImmutableMixin, OrgScopedModel):
    class Meta(ImmutableMixin.Meta):
        abstract = True
        constraints = [
            models.CheckConstraint(
                condition=models.Q(created_by__isnull=False),
                name="%(app_label)s_%(class)s_author",
            )
        ]


# The transferable field is the national ID (#462); "rfc" is its alias in Mexican organizations
# and stays valid in records issued before #462 (they are immutable).
NATIONAL_ID_GRANT = models.Q(fields=["rfc"]) | models.Q(fields=["national_id"])


class DataTransferAuthorization(TransferFact):
    recipient_institution = models.CharField(max_length=200)
    purpose = models.CharField(max_length=32, choices=[("uieb_shipment", "uieb_shipment")])
    fields = models.JSONField()
    center = models.ForeignKey("organizations.Center", on_delete=models.PROTECT, related_name="+")
    quadrant = models.ForeignKey(
        "geography.Quadrant", null=True, on_delete=models.PROTECT, related_name="+"
    )
    valid_from = models.DateTimeField()
    valid_until = models.DateTimeField()
    reference = models.CharField(max_length=1000)

    class Meta(TransferFact.Meta):
        constraints = [
            *TransferFact.Meta.constraints,
            models.CheckConstraint(
                condition=models.Q(valid_until__gt=models.F("valid_from")),
                name="privacy_transfer_valid_interval",
            ),
            models.CheckConstraint(
                condition=models.Q(purpose="uieb_shipment") & NATIONAL_ID_GRANT,
                name="privacy_transfer_supported_fields",
            ),
        ]


class DataTransferRevocation(TransferFact):
    authorization = models.OneToOneField(
        DataTransferAuthorization, on_delete=models.PROTECT, related_name="revocation"
    )
    reason = models.TextField()


class ArcoRequest(OrgScopedModel):
    """ARCO (access, rectification, cancellation, opposition) request; status moves forward.

    Two business-day clocks (#120, computed on the server only, never by a client):
    the response is due `due_on` (20 business days after `received_on`) and, once the response is
    communicated (`responded_on`), the fulfilment is due `fulfilment_due_on` (15 business days
    after). Each clock can be extended once by an equal period (`ArcoEvent`, kind `extension`).
    """

    class Kind(models.TextChoices):
        ACCESS = "access"
        RECTIFICATION = "rectification"
        CANCELLATION = "cancellation"
        OPPOSITION = "opposition"

    class Status(models.TextChoices):
        RECEIVED = "received"
        IN_PROGRESS = "in_progress"
        # The response was communicated to the holder; the fulfilment clock runs.
        RESPONDED = "responded"
        RESOLVED = "resolved"
        REJECTED = "rejected"

    request_type = models.CharField(max_length=16, choices=Kind.choices)
    # Opaque reference chosen by the officer; never the holder's name or contact data.
    requester_reference = models.CharField(max_length=200)
    received_on = models.DateField()
    # Deadline of the response clock (moves once if that clock is extended).
    due_on = models.DateField()
    responded_on = models.DateField(null=True, blank=True)
    fulfilment_due_on = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.RECEIVED)
    owner = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    resolution_note = models.TextField(blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["due_on", "id"]
        indexes = [models.Index(fields=["organization", "status", "due_on"])]
        constraints = [
            # Target of the composite same-organization FK of `ArcoEvent` (migration 0013).
            models.UniqueConstraint(
                fields=["organization", "id"], name="privacy_arcorequest_org_id"
            )
        ]


class ArcoEvent(ImmutableMixin, OrgScopedModel):
    """Insert-only history of an ARCO request: a status transition or a deadline extension.

    A transition keeps `from_status`/`to_status` and its `reason`; an extension keeps its `stage`
    (the clock), its `reason` (the justification) and the deadline before and after. At most one
    extension per request and clock (database constraint).
    """

    class Kind(models.TextChoices):
        TRANSITION = "transition"
        EXTENSION = "extension"

    class Stage(models.TextChoices):
        RESPONSE = "response"
        FULFILMENT = "fulfilment"

    arco_request = models.ForeignKey(ArcoRequest, on_delete=models.PROTECT, related_name="events")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    from_status = models.CharField(max_length=16, blank=True, default="")
    to_status = models.CharField(max_length=16, blank=True, default="")
    stage = models.CharField(max_length=16, blank=True, default="", choices=Stage.choices)
    reason = models.TextField()
    previous_due_on = models.DateField(null=True, blank=True)
    new_due_on = models.DateField(null=True, blank=True)

    class Meta(ImmutableMixin.Meta):
        ordering = ["created_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(kind="transition", stage="") & ~models.Q(to_status="")
                    | models.Q(kind="extension", from_status="", to_status="")
                    & ~models.Q(stage="")
                    & models.Q(previous_due_on__isnull=False, new_due_on__isnull=False)
                ),
                name="privacy_arcoevent_kind_fields",
            ),
            models.UniqueConstraint(
                fields=["arco_request", "stage"],
                condition=models.Q(kind="extension"),
                name="privacy_arcoevent_one_extension_per_clock",
            ),
        ]
        indexes = [models.Index(fields=["arco_request", "created_at"])]


class PortalSettings(OrgScopedModel):
    """Legacy portal switches (#439), read-only since #459: kept for history, never written.

    The portal reads `PortalConfigurationVersion`; migration 0010 copied each row into revision 1.
    """

    organization = models.OneToOneField(
        "organizations.Organization", on_delete=models.PROTECT, related_name="portal_settings"
    )
    enabled = models.BooleanField(default=False)
    # Subset of portal.PORTAL_INDICATORS.
    indicators = models.JSONField(default=list)
    updated_at = models.DateTimeField(auto_now=True)


class PortalConfigurationVersion(ImmutableMixin, OrgScopedModel):
    """One saved public-portal configuration of an organization (#459). Insert-only.

    The highest `revision` is in force from its `created_at`; a change is a new row with its
    author. Revision 1 of an organization that existed before #459 was copied from its
    `PortalSettings` row and the environment defaults (author null).
    """

    class SuppressionMode(models.TextChoices):
        THRESHOLD = "threshold"
        NONE = "none"

    class PeriodKind(models.TextChoices):
        ALL_TIME = "all_time"
        LAST_WEEKS = "last_weeks"
        DATE_RANGE = "date_range"

    revision = models.PositiveIntegerField()
    enabled = models.BooleanField()
    # Subset of portal.PORTAL_INDICATORS.
    indicators = models.JSONField()
    suppression_mode = models.CharField(max_length=16, choices=SuppressionMode.choices)
    min_cell = models.PositiveSmallIntegerField(null=True)
    exclude_open_blind_counts = models.BooleanField()
    totals_period = models.CharField(max_length=16, choices=PeriodKind.choices)
    totals_weeks = models.PositiveSmallIntegerField(null=True)
    totals_from = models.DateField(null=True)
    totals_to = models.DateField(null=True)
    # Null: every week since the first release (the behavior before #459).
    trends_weeks = models.PositiveSmallIntegerField(null=True)
    coverage_period = models.CharField(max_length=16, choices=PeriodKind.choices)
    coverage_weeks = models.PositiveSmallIntegerField(null=True)
    coverage_from = models.DateField(null=True)
    coverage_to = models.DateField(null=True)
    # [{report, formats[], audience}]; report is releases_by_week or coverage.
    downloads = models.JSONField()
    show_everything_ack = models.BooleanField()

    class Meta(ImmutableMixin.Meta):
        ordering = ["organization_id", "-revision"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "revision"], name="privacy_portalconfig_revision"
            ),
            models.CheckConstraint(
                condition=models.Q(revision__gte=1), name="privacy_portalconfig_revision_min"
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(suppression_mode="threshold", min_cell__gte=2)
                    | models.Q(
                        suppression_mode="none", min_cell__isnull=True, show_everything_ack=True
                    )
                ),
                name="privacy_portalconfig_suppression",
            ),
        ]


class ExportLog(OrgScopedModel):
    """One receipt per official export (W57 history); filters only, never row values."""

    dataset = models.CharField(max_length=16)
    date_from = models.DateField()
    date_to = models.DateField()
    recipient_institution = models.CharField(max_length=200, blank=True)
    row_count = models.PositiveIntegerField()
    rfc_rows_released = models.PositiveIntegerField()

    class Meta:
        ordering = ["-created_at", "-id"]


class ExportJob(OrgScopedModel):
    """A W57 export too large for one response (#121): runs in Celery, artifact stays private.

    The request is immutable; only the lifecycle columns change (queued -> running -> ready|failed,
    ready -> expired). The artifact is never public and never an authorization token: every
    download re-checks the requester's current `export.run` authority. Nothing is deleted.
    """

    dataset = models.CharField(max_length=16)
    file_format = models.CharField(max_length=4)
    date_from = models.DateField()
    date_to = models.DateField()
    recipient_institution = models.CharField(max_length=200, blank=True)
    purpose = models.CharField(max_length=32, blank=True)
    include_voided = models.BooleanField(default=False)
    status = models.CharField(max_length=7, default="queued")
    error_code = models.CharField(max_length=64, blank=True)
    row_count = models.PositiveIntegerField(null=True)
    object_key = models.CharField(max_length=100, blank=True)
    size_bytes = models.PositiveBigIntegerField(null=True)
    sha256 = models.CharField(max_length=64, blank=True)
    finished_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=["queued", "running", "ready", "failed", "expired"]),
                name="privacy_exportjob_status",
            ),
            models.CheckConstraint(
                condition=models.Q(file_format__in=["csv", "xlsx"]),
                name="privacy_exportjob_format",
            ),
            models.CheckConstraint(
                condition=models.Q(date_to__gte=models.F("date_from")),
                name="privacy_exportjob_dates",
            ),
        ]


class ReportRevision(TransferFact):
    """A revised export (#457): `export_job` re-runs the request of `original` after a correction.

    Insert-only. Revision 1 is the original itself (no row); every row here is revision >= 2 and
    carries the reason. The original job and its retained facts (hash, size, rows, time) are never
    touched, so the history keeps original and revised side by side.
    """

    original = models.ForeignKey(ExportJob, on_delete=models.PROTECT, related_name="revisions")
    export_job = models.OneToOneField(
        ExportJob, on_delete=models.PROTECT, related_name="revision_of"
    )
    revision = models.PositiveSmallIntegerField()
    reason = models.TextField()

    class Meta(TransferFact.Meta):
        ordering = ["original_id", "revision"]
        constraints = [
            *TransferFact.Meta.constraints,
            models.UniqueConstraint(
                fields=["original", "revision"], name="privacy_reportrevision_number"
            ),
            models.CheckConstraint(
                condition=models.Q(revision__gte=2), name="privacy_reportrevision_min"
            ),
            models.CheckConstraint(
                condition=~models.Q(original=models.F("export_job")),
                name="privacy_reportrevision_distinct",
            ),
        ]


class ApiKey(OrgScopedModel):
    """Read access of one institution to the portal data (W66). The secret is never stored.

    Only a SHA-256 digest of the secret is kept (it is 256 random bits, so a slow hash adds
    nothing); `prefix` is the public part used to find the row. Revocation is a fact on the row
    (who, when, why); nothing is deleted and the audit trail lives in `ApiKeyEvent`.
    """

    institution = models.CharField(max_length=200)
    prefix = models.CharField(max_length=12, unique=True)
    secret_digest = models.CharField(max_length=64)
    center = models.ForeignKey("organizations.Center", on_delete=models.PROTECT, related_name="+")
    quadrant = models.ForeignKey(
        "geography.Quadrant", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    # Subset of portal.PORTAL_INDICATORS.
    endpoints = models.JSONField()
    rate_limit_per_day = models.PositiveIntegerField()
    valid_from = models.DateTimeField()
    valid_until = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    revoke_reason = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(valid_until__gt=models.F("valid_from")),
                name="privacy_apikey_valid_interval",
            ),
            models.CheckConstraint(
                condition=models.Q(rate_limit_per_day__gt=0),
                name="privacy_apikey_rate_positive",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(revoked_at__isnull=True, revoked_by__isnull=True, revoke_reason="")
                    | (
                        models.Q(revoked_at__isnull=False, revoked_by__isnull=False)
                        & ~models.Q(revoke_reason="")
                    )
                ),
                name="privacy_apikey_revocation_consistent",
            ),
            # One live key per institution: revoke it before issuing another.
            models.UniqueConstraint(
                models.F("organization"),
                Lower("institution"),
                condition=models.Q(revoked_at__isnull=True),
                name="privacy_apikey_one_live_per_institution",
            ),
        ]


class ApiKeyEvent(ImmutableMixin, OrgScopedModel):
    """Insert-only key lifecycle/access audit; anonymous refusals have no invented tenant."""

    organization = models.ForeignKey(  # type: ignore[assignment]  # Anonymous refusals have no tenant.
        "organizations.Organization",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    key = models.ForeignKey(
        ApiKey, on_delete=models.PROTECT, null=True, blank=True, related_name="events"
    )
    kind = models.CharField(
        max_length=16,
        choices=[
            ("created", "created"),
            ("revoked", "revoked"),
            ("used", "used"),
            ("refused", "refused"),
        ],
    )
    detail = models.TextField(blank=True, default="")

    class Meta(ImmutableMixin.Meta):
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(kind__in=["created", "revoked", "used", "refused"]),
                name="privacy_apikeyevent_kind",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(key__isnull=False, organization__isnull=False)
                    | models.Q(
                        kind="refused",
                        key__isnull=True,
                        organization__isnull=True,
                        created_by__isnull=True,
                    )
                ),
                name="privacy_apikeyevent_context",
            ),
        ]


class NoticeVersion(ImmutableMixin, OrgScopedModel):
    """A published privacy notice (one row per version and locale; a change is a new version).

    `purposes` lists the optional purpose codes a user may consent to separately; work access
    never depends on them.
    """

    version = models.CharField(max_length=40)
    locale = models.CharField(max_length=5)
    effective_from = models.DateTimeField()
    body = models.TextField()
    purposes = models.JSONField(default=list)

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "version", "locale"], name="privacy_notice_version_unique"
            )
        ]


class NoticeReceipt(ImmutableMixin, OrgScopedModel):
    """A user acknowledged a notice version. `created_at` is the receipt time.

    Receipt is not consent: `consents` records the optional purposes separately, and a user who
    refuses them still holds a receipt.
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    notice = models.ForeignKey(NoticeVersion, on_delete=models.PROTECT, related_name="+")
    # Copy of `notice.version`: one receipt per user and version whatever the locale row.
    version = models.CharField(max_length=40)
    channel = models.CharField(max_length=10, choices=[("web", "web"), ("mobile", "mobile")])
    consents = models.JSONField(default=dict)

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "user", "version"], name="privacy_notice_receipt_unique"
            )
        ]
