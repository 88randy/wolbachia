"""Generated read contracts for physical labels and retained source lifecycle facts."""

from typing import Any

from rest_framework import serializers

from field_sync.models import EventStatus


class TransferCodeQuerySerializer(serializers.Serializer[Any]):
    code = serializers.CharField(max_length=200, trim_whitespace=False)
    expected_revision = serializers.IntegerField(min_value=0)


class TransferCodeMatchSerializer(serializers.Serializer[Any]):
    line_id = serializers.UUIDField()
    lot_code = serializers.CharField()
    piece_code = serializers.CharField(allow_null=True)
    piece_ordinal = serializers.IntegerField(allow_null=True, min_value=1)
    unit = serializers.CharField()
    supply_label = serializers.CharField()
    quantity = serializers.CharField()


class TransferCodeResolutionSerializer(serializers.Serializer[Any]):
    status = serializers.ChoiceField(choices=["expected", "ambiguous", "unknown"])
    revision = serializers.IntegerField(min_value=0)
    matches = TransferCodeMatchSerializer(many=True)


class TransferSourceLifecycleSerializer(serializers.Serializer[Any]):
    source_event_id = serializers.UUIDField()
    status = serializers.ChoiceField(choices=EventStatus.choices)
    code = serializers.CharField()
    params = serializers.JSONField()
    is_effective = serializers.BooleanField()
    is_voided = serializers.BooleanField()
    voided_at = serializers.DateTimeField(allow_null=True)
    void_reason_code = serializers.CharField(allow_blank=True)
    void_reason_label_es = serializers.CharField(allow_null=True)
    void_reason_label_en = serializers.CharField(allow_null=True)
    void_reason = serializers.CharField(allow_blank=True)
    voided_by_id = serializers.UUIDField(allow_null=True)
    voided_by_label = serializers.CharField(allow_null=True)
