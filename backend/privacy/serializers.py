"""Wire shapes of the privacy endpoints; services own the writes."""

from datetime import datetime
from typing import Any

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.time import localdate, server_now
from holidays.business_days import BusinessCalendar
from privacy.arco import active_clock, remaining_business_days
from privacy.export_jobs import ARTIFACT_RETENTION
from privacy.models import (
    ApiKey,
    ArcoEvent,
    ArcoRequest,
    DataTransferAuthorization,
    ExportJob,
    ExportLog,
    PortalConfigurationVersion,
)
from privacy.portal_config import (
    DOWNLOAD_AUDIENCES,
    DOWNLOAD_FORMATS,
    DOWNLOADABLE_REPORTS,
    PORTAL_INDICATORS,
)


class TransferAuthorizationSerializer(serializers.ModelSerializer[DataTransferAuthorization]):
    center_id = serializers.UUIDField(read_only=True)
    center_name = serializers.CharField(source="center.name", read_only=True)
    quadrant_id = serializers.UUIDField(read_only=True, allow_null=True)
    quadrant_code = serializers.CharField(source="quadrant.code", read_only=True, default=None)
    created_by_name = serializers.CharField(read_only=True, allow_null=True, default=None)
    status = serializers.SerializerMethodField()
    revoked_at = serializers.SerializerMethodField()
    revocation_reason = serializers.SerializerMethodField()

    class Meta:
        model = DataTransferAuthorization
        fields = [
            "id",
            "recipient_institution",
            "purpose",
            "fields",
            "center_id",
            "center_name",
            "quadrant_id",
            "quadrant_code",
            "valid_from",
            "valid_until",
            "reference",
            "created_by_name",
            "status",
            "revoked_at",
            "revocation_reason",
            "created_at",
        ]
        read_only_fields = fields

    def get_status(self, obj: DataTransferAuthorization) -> str:
        if hasattr(obj, "revocation"):
            return "revoked"
        now = server_now()
        if obj.valid_until <= now:
            return "expired"
        return "scheduled" if obj.valid_from > now else "active"

    def get_revoked_at(self, obj: DataTransferAuthorization) -> Any:  # noqa: ANN401
        revocation = getattr(obj, "revocation", None)
        return revocation.created_at if revocation else None

    def get_revocation_reason(self, obj: DataTransferAuthorization) -> str | None:
        revocation = getattr(obj, "revocation", None)
        return revocation.reason if revocation else None


class TransferAuthorizationCreateSerializer(serializers.Serializer[Any]):
    recipient_institution = serializers.CharField(max_length=200)
    center_id = serializers.UUIDField()
    quadrant_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    valid_from = serializers.DateTimeField()
    valid_until = serializers.DateTimeField()
    reference = serializers.CharField(max_length=1000)
    # The API field is named `fields`, which shadows `Serializer.fields` for the type checker only.
    fields = serializers.ListField(  # type: ignore[assignment]
        child=serializers.CharField(max_length=32), required=False, max_length=5
    )


class TransferRevocationSerializer(serializers.Serializer[Any]):
    reason = serializers.CharField(max_length=2000)


class ArcoRequestSerializer(serializers.ModelSerializer[ArcoRequest]):
    owner_id = serializers.UUIDField(read_only=True, allow_null=True)
    owner_name = serializers.CharField(read_only=True, allow_null=True, default=None)
    # Deprecated calendar-day count; clients read `remaining_business_days` (#120).
    remaining_days = serializers.SerializerMethodField()
    remaining_business_days = serializers.SerializerMethodField()
    active_stage = serializers.SerializerMethodField()
    response_extended = serializers.SerializerMethodField()
    fulfilment_extended = serializers.SerializerMethodField()

    def __init__(self, *args: Any, **kwargs: Any) -> None:  # noqa: ANN401
        super().__init__(*args, **kwargs)
        self._calendars: dict[Any, BusinessCalendar] = {}

    class Meta:
        model = ArcoRequest
        fields = [
            "id",
            "request_type",
            "requester_reference",
            "received_on",
            "due_on",
            "responded_on",
            "fulfilment_due_on",
            "status",
            "owner_id",
            "owner_name",
            "resolution_note",
            "resolved_at",
            "remaining_days",
            "remaining_business_days",
            "active_stage",
            "response_extended",
            "fulfilment_extended",
            "created_at",
        ]
        read_only_fields = fields

    def get_remaining_days(self, obj: ArcoRequest) -> int | None:
        if obj.status in {ArcoRequest.Status.RESOLVED, ArcoRequest.Status.REJECTED}:
            return None
        organization = (
            getattr(self.context.get("request"), "organization", None) or obj.organization
        )
        return (obj.due_on - localdate(organization)).days

    def _organization(self, obj: ArcoRequest) -> Any:  # noqa: ANN401
        return getattr(self.context.get("request"), "organization", None) or obj.organization

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_remaining_business_days(self, obj: ArcoRequest) -> int | None:
        """Business days left on the active clock; negative when overdue, null when closed."""
        organization = self._organization(obj)
        calendar = self._calendars.setdefault(organization.pk, BusinessCalendar(organization))
        return remaining_business_days(obj, calendar)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_active_stage(self, obj: ArcoRequest) -> str | None:
        clock = active_clock(obj)
        return None if clock is None else str(clock[0])

    def _extended(self, obj: ArcoRequest, stage: str) -> bool:
        return any(
            event.kind == ArcoEvent.Kind.EXTENSION and event.stage == stage
            for event in obj.events.all()
        )

    def get_response_extended(self, obj: ArcoRequest) -> bool:
        return self._extended(obj, ArcoEvent.Stage.RESPONSE)

    def get_fulfilment_extended(self, obj: ArcoRequest) -> bool:
        return self._extended(obj, ArcoEvent.Stage.FULFILMENT)


class ArcoCreateSerializer(serializers.Serializer[Any]):
    request_type = serializers.ChoiceField(choices=ArcoRequest.Kind.choices)
    requester_reference = serializers.CharField(max_length=200)
    received_on = serializers.DateField(required=False)
    owner_id = serializers.UUIDField(required=False, allow_null=True, default=None)


class ArcoUpdateSerializer(serializers.Serializer[Any]):
    owner_id = serializers.UUIDField(required=False, allow_null=True)


class ArcoTransitionSerializer(serializers.Serializer[Any]):
    status = serializers.ChoiceField(
        choices=[
            ArcoRequest.Status.IN_PROGRESS.value,
            ArcoRequest.Status.RESPONDED.value,
            ArcoRequest.Status.RESOLVED.value,
            ArcoRequest.Status.REJECTED.value,
        ]
    )
    reason = serializers.CharField(max_length=4000)


class ArcoExtendSerializer(serializers.Serializer[Any]):
    stage = serializers.ChoiceField(choices=ArcoEvent.Stage.values)
    justification = serializers.CharField(max_length=4000)


class ArcoEventSerializer(serializers.ModelSerializer[ArcoEvent]):
    created_by_id = serializers.UUIDField(read_only=True, allow_null=True)
    # `response`, `fulfilment` or empty for a transition.
    stage = serializers.CharField(read_only=True)
    # Null unless the reader holds `user.lookup` (people are named only to those who may look them up).
    created_by_name = serializers.CharField(read_only=True, allow_null=True, default=None)

    class Meta:
        model = ArcoEvent
        fields = [
            "id",
            "kind",
            "from_status",
            "to_status",
            "stage",
            "reason",
            "previous_due_on",
            "new_due_on",
            "created_by_id",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = fields


class ArcoResolveSerializer(serializers.Serializer[Any]):
    outcome = serializers.ChoiceField(
        choices=[ArcoRequest.Status.RESOLVED.value, ArcoRequest.Status.REJECTED.value]
    )
    resolution_note = serializers.CharField(max_length=4000)


class ExportQuerySerializer(serializers.Serializer[Any]):
    dataset = serializers.ChoiceField(choices=["releases", "readings", "lab_results"])
    file_format = serializers.ChoiceField(choices=["csv", "xlsx"], default="csv")
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    recipient_institution = serializers.CharField(max_length=200, required=False, allow_blank=True)
    include_voided = serializers.BooleanField(default=False)
    purpose = serializers.ChoiceField(
        choices=DataTransferAuthorization._meta.get_field("purpose").flatchoices,
        required=False,
        allow_blank=True,
        default="",
    )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs["date_to"] < attrs["date_from"]:
            raise serializers.ValidationError({"date_to": "invalid_interval"})
        return attrs


class ExportJobSerializer(serializers.ModelSerializer[ExportJob]):
    expires_at = serializers.SerializerMethodField()

    class Meta:
        model = ExportJob
        fields = [
            "id",
            "dataset",
            "file_format",
            "date_from",
            "date_to",
            "include_voided",
            "status",
            "error_code",
            "row_count",
            "created_at",
            "finished_at",
            "expires_at",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_expires_at(self, job: ExportJob) -> datetime | None:
        return None if job.finished_at is None else job.finished_at + ARTIFACT_RETENTION


class ExportRevisionWriteSerializer(serializers.Serializer[Any]):
    reason = serializers.CharField(min_length=10, max_length=1000, trim_whitespace=True)


class ExportRevisionSerializer(serializers.Serializer[Any]):
    """One entry of the original/revised history; revision 1 is the original (no reason)."""

    revision = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(allow_null=True)
    job = ExportJobSerializer()
    sha256 = serializers.CharField(allow_blank=True)
    size_bytes = serializers.IntegerField(allow_null=True)


class ExportPreviewSerializer(serializers.Serializer[Any]):
    job_id = serializers.UUIDField()
    columns = serializers.ListField(child=serializers.CharField())
    rows = serializers.ListField(child=serializers.ListField(child=serializers.CharField()))
    row_count = serializers.IntegerField(allow_null=True)
    truncated = serializers.BooleanField()


class ExportAcceptedSerializer(serializers.Serializer[Any]):
    """202: the export is too large for one response and runs as a job."""

    job_id = serializers.UUIDField()
    status_url = serializers.CharField()


class PortalDownloadEntrySerializer(serializers.Serializer[Any]):
    report = serializers.ChoiceField(choices=list(DOWNLOADABLE_REPORTS))
    formats = serializers.ListField(
        child=serializers.ChoiceField(choices=list(DOWNLOAD_FORMATS)), min_length=1, max_length=2
    )
    audience = serializers.ChoiceField(choices=list(DOWNLOAD_AUDIENCES))


class PortalConfigurationFieldsSerializer(serializers.Serializer[Any]):
    """Every field is required (REG-06-G1): a missing one is a 400, never a 500."""

    enabled = serializers.BooleanField()
    indicators = serializers.ListField(
        child=serializers.ChoiceField(choices=list(PORTAL_INDICATORS)), max_length=20
    )
    suppression_mode = serializers.ChoiceField(
        choices=PortalConfigurationVersion.SuppressionMode.choices
    )
    min_cell = serializers.IntegerField(allow_null=True, max_value=1000)
    exclude_open_blind_counts = serializers.BooleanField()
    totals_period = serializers.ChoiceField(choices=PortalConfigurationVersion.PeriodKind.choices)
    totals_weeks = serializers.IntegerField(allow_null=True)
    totals_from = serializers.DateField(allow_null=True)
    totals_to = serializers.DateField(allow_null=True)
    trends_weeks = serializers.IntegerField(allow_null=True)
    coverage_period = serializers.ChoiceField(choices=PortalConfigurationVersion.PeriodKind.choices)
    coverage_weeks = serializers.IntegerField(allow_null=True)
    coverage_from = serializers.DateField(allow_null=True)
    coverage_to = serializers.DateField(allow_null=True)
    downloads = PortalDownloadEntrySerializer(many=True, max_length=8)
    show_everything_ack = serializers.BooleanField()


class PortalConfigurationWriteSerializer(PortalConfigurationFieldsSerializer):
    expected_revision = serializers.IntegerField(min_value=0)


class PortalConfigurationSerializer(PortalConfigurationFieldsSerializer):
    """The configuration in force; `revision` 0 means never configured (portal off)."""

    revision = serializers.IntegerField()
    author_name = serializers.CharField(allow_null=True)
    created_at = serializers.DateTimeField(allow_null=True)


class PortalPeriodSerializer(serializers.Serializer[Any]):
    kind = serializers.ChoiceField(choices=PortalConfigurationVersion.PeriodKind.choices)
    # `from` is a Python keyword: declared below through `fields`.
    to = serializers.DateField(allow_null=True)

    def get_fields(self) -> dict[str, serializers.Field[Any, Any, Any, Any]]:
        fields = super().get_fields()
        fields["from"] = serializers.DateField(allow_null=True)
        return fields


class PortalIndicatorsSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField(allow_null=True)
    period = PortalPeriodSerializer()
    values = serializers.DictField(child=serializers.FloatField(allow_null=True))
    suppressed = serializers.DictField(child=serializers.BooleanField())
    suppression_policy_version = serializers.CharField()


class PortalOrganizationSerializer(serializers.Serializer[Any]):
    name = serializers.CharField()
    slug = serializers.CharField()
    logo_url = serializers.CharField(allow_null=True)


class PortalHomeSerializer(serializers.Serializer[Any]):
    organization = PortalOrganizationSerializer()
    enabled_indicators = serializers.ListField(child=serializers.CharField())
    indicators = PortalIndicatorsSerializer()
    suppression_policy_version = serializers.CharField()


class PortalReleaseRowSerializer(serializers.Serializer[Any]):
    week_start = serializers.DateField()
    area_code = serializers.CharField()
    releases = serializers.IntegerField(allow_null=True)
    quantity = serializers.IntegerField(allow_null=True)
    suppressed = serializers.BooleanField()


class PortalReleasesSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField(allow_null=True)
    period = PortalPeriodSerializer()
    unit = serializers.CharField()
    rows = PortalReleaseRowSerializer(many=True)
    suppression_policy_version = serializers.CharField()


class PortalAreaSerializer(serializers.Serializer[Any]):
    area_code = serializers.CharField()
    geometry = serializers.JSONField()
    releases = serializers.IntegerField(allow_null=True)
    suppressed = serializers.BooleanField()


class PortalCoverageSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField(allow_null=True)
    period = PortalPeriodSerializer()
    areas = PortalAreaSerializer(many=True)
    suppression_policy_version = serializers.CharField()


class PortalDownloadItemSerializer(serializers.Serializer[Any]):
    """One W71 report for this caller: its formats, audience, period and cut-off."""

    report = serializers.ChoiceField(choices=list(DOWNLOADABLE_REPORTS))
    formats = serializers.ListField(child=serializers.ChoiceField(choices=list(DOWNLOAD_FORMATS)))
    audience = serializers.ChoiceField(choices=list(DOWNLOAD_AUDIENCES))
    period = PortalPeriodSerializer()
    cutoff = serializers.DateTimeField(allow_null=True)


class PortalDownloadsSerializer(serializers.Serializer[Any]):
    suppression_policy_version = serializers.CharField()
    # True when the session holds `portal.read` here: signed-in reports and the API page show.
    signed_in = serializers.BooleanField()
    api_docs_url = serializers.CharField(allow_null=True)
    reports = PortalDownloadItemSerializer(many=True)


class ExportLogSerializer(serializers.ModelSerializer[ExportLog]):
    actor_name = serializers.CharField(read_only=True, allow_null=True, default=None)

    class Meta:
        model = ExportLog
        fields = [
            "id",
            "dataset",
            "date_from",
            "date_to",
            "recipient_institution",
            "row_count",
            "rfc_rows_released",
            "actor_name",
            "created_at",
        ]
        read_only_fields = fields


class ApiKeySerializer(serializers.ModelSerializer[ApiKey]):
    """What the list and the detail show. The secret and its digest are never a field here."""

    center_id = serializers.UUIDField(read_only=True)
    center_name = serializers.CharField(source="center.name", read_only=True)
    quadrant_id = serializers.UUIDField(read_only=True, allow_null=True)
    quadrant_code = serializers.CharField(source="quadrant.code", read_only=True, default=None)
    created_by_name = serializers.CharField(read_only=True, allow_null=True, default=None)
    revoked_by_name = serializers.CharField(read_only=True, allow_null=True, default=None)
    status = serializers.SerializerMethodField()

    class Meta:
        model = ApiKey
        fields = [
            "id",
            "institution",
            "prefix",
            "center_id",
            "center_name",
            "quadrant_id",
            "quadrant_code",
            "endpoints",
            "rate_limit_per_day",
            "valid_from",
            "valid_until",
            "status",
            "revoked_at",
            "revoke_reason",
            "revoked_by_name",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = fields

    def get_status(self, obj: ApiKey) -> str:
        if obj.revoked_at is not None:
            return "revoked"
        now = server_now()
        if obj.valid_until <= now:
            return "expired"
        return "scheduled" if obj.valid_from > now else "active"


class ApiKeyCreatedSerializer(ApiKeySerializer):
    """The one response that carries the secret: the creation answer, never a read."""

    secret = serializers.CharField(read_only=True)

    class Meta(ApiKeySerializer.Meta):
        fields = [*ApiKeySerializer.Meta.fields, "secret"]
        read_only_fields = fields


class ApiKeyCreateSerializer(serializers.Serializer[Any]):
    institution = serializers.CharField(max_length=200)
    center_id = serializers.UUIDField()
    quadrant_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    endpoints = serializers.ListField(
        child=serializers.CharField(max_length=32), allow_empty=False, max_length=20
    )
    rate_limit_per_day = serializers.IntegerField(min_value=1, max_value=1_000_000)
    valid_from = serializers.DateTimeField()
    valid_until = serializers.DateTimeField()


class ApiKeyRevokeSerializer(serializers.Serializer[Any]):
    reason = serializers.CharField(max_length=2000)


class RetentionRowSerializer(serializers.Serializer[Any]):
    code = serializers.CharField()
    period_days = serializers.IntegerField()
    action = serializers.ChoiceField(choices=("delete", "unlink"))
    last_run_at = serializers.DateTimeField(allow_null=True)
    records_processed = serializers.IntegerField(allow_null=True)


class RetentionSerializer(serializers.Serializer[Any]):
    nightly_at = serializers.CharField()
    timezone = serializers.CharField()
    rows = RetentionRowSerializer(many=True)
