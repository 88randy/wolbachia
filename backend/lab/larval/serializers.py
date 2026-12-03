"""Explicit request and response shapes; the API returns codes and params, never user text."""

from typing import Any

from rest_framework import serializers

from core.exceptions import FieldValidationError
from core.void_reason import VOID_REASON_MAX_LENGTH
from lab.larval.protocols import METRIC_CODES, PROTOCOL_CODE
from lab.larval.services import FORBIDDEN_SOURCE_FIELDS

MAX_COUNT = 1_000_000


class SurveyWriteSerializer(serializers.Serializer[Any]):
    quadrant = serializers.UUIDField()
    surveyed_on = serializers.DateField()
    species = serializers.CharField(max_length=32)
    protocol = serializers.CharField(max_length=64, default=PROTOCOL_CODE)
    houses_inspected = serializers.IntegerField(min_value=0, max_value=MAX_COUNT)
    houses_positive = serializers.IntegerField(min_value=0, max_value=MAX_COUNT)
    containers_inspected = serializers.IntegerField(min_value=0, max_value=MAX_COUNT)
    containers_positive = serializers.IntegerField(min_value=0, max_value=MAX_COUNT)
    total_pupae = serializers.IntegerField(min_value=0, max_value=MAX_COUNT)
    houses_positive_pupae = serializers.IntegerField(min_value=0, max_value=MAX_COUNT)

    def to_internal_value(self, data: Any) -> dict[str, Any]:  # noqa: ANN401 -- DRF protocol
        for name in FORBIDDEN_SOURCE_FIELDS:
            if name in data:
                raise FieldValidationError(name, "source_mixing_not_allowed")
        values: dict[str, Any] = super().to_internal_value(data)
        return values


class SurveyQuerySerializer(serializers.Serializer[Any]):
    center = serializers.UUIDField(required=False)
    quadrant = serializers.UUIDField(required=False)
    species = serializers.CharField(max_length=32, required=False)
    protocol = serializers.CharField(max_length=64, required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    include_voided = serializers.BooleanField(required=False, default=False)
    ordering = serializers.ChoiceField(
        choices=["-surveyed_on", "surveyed_on", "code", "-code"], default="-surveyed_on"
    )


class LarvalBandSerializer(serializers.Serializer[Any]):
    status = serializers.ChoiceField(choices=["classified", "unconfigured", "not_applicable"])
    code = serializers.CharField(allow_null=True)
    protocol = serializers.CharField(allow_null=True)


class LarvalCalculationSerializer(serializers.Serializer[Any]):
    metric = serializers.CharField()
    numerator = serializers.IntegerField()
    denominator = serializers.IntegerField()
    value = serializers.FloatField(allow_null=True)
    unit = serializers.CharField()
    protocol = serializers.CharField()
    reason = serializers.ChoiceField(
        choices=["zero_denominator", "protocol_not_verified"], allow_null=True
    )
    band = LarvalBandSerializer()


class SurveySerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    code = serializers.CharField()
    center_id = serializers.UUIDField()
    quadrant_id = serializers.UUIDField()
    surveyed_on = serializers.DateField()
    species = serializers.CharField()
    protocol = serializers.CharField()
    houses_inspected = serializers.IntegerField()
    houses_positive = serializers.IntegerField()
    containers_inspected = serializers.IntegerField()
    containers_positive = serializers.IntegerField()
    total_pupae = serializers.IntegerField()
    houses_positive_pupae = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    created_by = serializers.UUIDField()
    is_voided = serializers.BooleanField()
    void_reason = serializers.CharField(allow_null=True)
    calculations = LarvalCalculationSerializer(many=True)


class SurveyVoidSerializer(serializers.Serializer[Any]):
    reason = serializers.CharField(max_length=VOID_REASON_MAX_LENGTH, trim_whitespace=False)


class LarvalModuleStateSerializer(serializers.Serializer[Any]):
    enabled = serializers.BooleanField()
    adopted_metrics = serializers.ListField(child=serializers.CharField())
    since = serializers.DateTimeField(allow_null=True)


class LarvalModuleWriteSerializer(serializers.Serializer[Any]):
    enabled = serializers.BooleanField()
    adopted_metrics = serializers.ListField(
        child=serializers.CharField(max_length=16), required=False, max_length=len(METRIC_CODES)
    )


class LarvalMetricDefinitionSerializer(serializers.Serializer[Any]):
    code = serializers.CharField()
    numerator = serializers.CharField()
    denominator = serializers.CharField()
    unit = serializers.CharField()
    aliases = serializers.ListField(child=serializers.CharField())
    adopted = serializers.BooleanField()
    banded = serializers.BooleanField()


class LarvalProtocolSerializer(serializers.Serializer[Any]):
    code = serializers.CharField()
    species = serializers.ListField(child=serializers.CharField())
    metrics = LarvalMetricDefinitionSerializer(many=True)
