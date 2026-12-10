"""Closed request schemas and explicit projections; no token, IP or contributor data."""

from typing import Any

from rest_framework import serializers

from core.void_reason import VoidReasonField
from lab.annotation_serializers import (
    MAX_ANNOTATION_MARKS,
    BoundedMarksField,
    EggMarkSerializer,
    PixelIntegerField,
)
from ovitraps.payloads import StrictBooleanField, StrictPayloadSerializer
from public_counting.models import DECISION_REASONS, LOCALES, OUTCOMES
from public_counting.selectors import STATUSES

MAX_LICENCE_BODY = 20_000


class PublicCountingSettingsSerializer(serializers.Serializer[Any]):
    enabled = serializers.BooleanField()
    default_link_quota = serializers.IntegerField(min_value=1, max_value=100_000)
    licence_version = serializers.CharField(allow_null=True, read_only=True)
    updated_at = serializers.DateTimeField(allow_null=True, read_only=True)


class ContributionLicencePublishSerializer(StrictPayloadSerializer):
    version = serializers.RegexField(r"^[A-Za-z0-9._-]{1,40}$")
    bodies = serializers.DictField(
        child=serializers.CharField(max_length=MAX_LICENCE_BODY, trim_whitespace=False)
    )

    def validate_bodies(self, value: dict[str, str]) -> dict[str, str]:
        if not set(value) <= {code for code, _ in LOCALES}:
            raise serializers.ValidationError("Unknown locale.", code="invalid_choice")
        return value


class ContributionLicenceSerializer(serializers.Serializer[Any]):
    version = serializers.CharField()
    locale = serializers.CharField()
    body = serializers.CharField()
    effective_from = serializers.DateTimeField()


class ContributionLinkCreateSerializer(StrictPayloadSerializer):
    label = serializers.CharField(max_length=120, allow_blank=True, default="")
    expires_at = serializers.DateTimeField()
    max_submissions = serializers.IntegerField(min_value=1, max_value=100_000, required=False)


class ContributionLinkSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    code = serializers.CharField()
    label = serializers.CharField()
    expires_at = serializers.DateTimeField()
    max_submissions = serializers.IntegerField()
    submission_count = serializers.IntegerField()
    revoked_at = serializers.DateTimeField(allow_null=True)
    created_at = serializers.DateTimeField()


class ContributionLinkCreatedSerializer(ContributionLinkSerializer):
    """Returned once, at creation: the only time the token leaves the server."""

    token = serializers.CharField()


class ContributionLinkRevokeSerializer(StrictPayloadSerializer):
    reason_code = serializers.CharField(max_length=64)
    reason = VoidReasonField(allow_blank=True, required=False, default="", trim_whitespace=False)


class PublicSubmissionQuerySerializer(serializers.Serializer[Any]):
    status = serializers.ChoiceField(choices=STATUSES, required=False)
    link = serializers.CharField(max_length=16, required=False)


class PublicDecisionVoidSerializer(serializers.Serializer[Any]):
    revision = serializers.IntegerField()
    reason_code = serializers.CharField()
    reason = serializers.CharField()
    author = serializers.UUIDField()
    created_at = serializers.DateTimeField()


class PublicDecisionSerializer(serializers.Serializer[Any]):
    revision = serializers.IntegerField()
    outcome = serializers.ChoiceField(choices=OUTCOMES)
    reason_code = serializers.ChoiceField(choices=DECISION_REASONS)
    reason = serializers.CharField()
    author = serializers.UUIDField()
    created_at = serializers.DateTimeField()
    void = PublicDecisionVoidSerializer(allow_null=True)


class PublicSubmissionSummarySerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    reference = serializers.CharField()
    link_code = serializers.CharField()
    status = serializers.ChoiceField(choices=STATUSES)
    revision = serializers.IntegerField()
    box_count = serializers.IntegerField()
    point_count = serializers.IntegerField()
    licence_version = serializers.CharField()
    created_at = serializers.DateTimeField()


class PublicSubmissionDetailSerializer(PublicSubmissionSummarySerializer):
    image_url = serializers.CharField()
    image_width = serializers.IntegerField()
    image_height = serializers.IntegerField()
    marks = serializers.ListField(child=EggMarkSerializer())
    tool_version = serializers.CharField()
    elapsed_seconds = serializers.IntegerField(allow_null=True)
    decisions = PublicDecisionSerializer(many=True)


class PublicDecisionInputSerializer(StrictPayloadSerializer):
    outcome = serializers.ChoiceField(choices=OUTCOMES)
    reason_code = serializers.ChoiceField(choices=DECISION_REASONS)
    reason = VoidReasonField(allow_blank=True, required=False, default="", trim_whitespace=False)
    expected_revision = serializers.IntegerField(min_value=0)


class PublicDecisionVoidInputSerializer(StrictPayloadSerializer):
    reason_code = serializers.CharField(max_length=64)
    reason = VoidReasonField(allow_blank=True, required=False, default="", trim_whitespace=False)
    expected_revision = serializers.IntegerField(min_value=0)


# --- Public ---------------------------------------------------------------------------------


class PublicOrganizationSerializer(serializers.Serializer[Any]):
    name = serializers.CharField()


class PublicLimitsSerializer(serializers.Serializer[Any]):
    max_bytes = serializers.IntegerField()
    max_pixels = serializers.IntegerField()
    max_marks = serializers.IntegerField()


class PublicLicenceSerializer(serializers.Serializer[Any]):
    version = serializers.CharField()
    locale = serializers.CharField()
    body = serializers.CharField()


class ContributionPageSerializer(serializers.Serializer[Any]):
    organization = PublicOrganizationSerializer()
    licence = PublicLicenceSerializer()
    limits = PublicLimitsSerializer()


class PublicUploadSerializer(serializers.Serializer[Any]):
    upload_id = serializers.UUIDField()
    image_width = serializers.IntegerField()
    image_height = serializers.IntegerField()


class PublicSubmissionInputSerializer(StrictPayloadSerializer):
    client_submission_id = serializers.UUIDField()
    upload_id = serializers.UUIDField()
    image_width = PixelIntegerField(min_value=1)
    image_height = PixelIntegerField(min_value=1)
    marks = BoundedMarksField(child=EggMarkSerializer(), max_length=MAX_ANNOTATION_MARKS)
    tool_version = serializers.CharField(max_length=64)
    elapsed_seconds = PixelIntegerField(min_value=0, max_value=2_147_483_647, required=False)
    licence_version = serializers.CharField(max_length=40)
    licence_accepted = StrictBooleanField()


class PublicSubmissionSerializer(serializers.Serializer[Any]):
    public_id = serializers.UUIDField()
    status = serializers.ChoiceField(choices=STATUSES)
