"""Wire shapes of frozen metric snapshots; labels stay codes, never user text."""

from typing import Any

from rest_framework import serializers

from analytics.models import MetricSnapshot
from analytics.services import SNAPSHOT_METRICS


class SnapshotQuerySerializer(serializers.Serializer[Any]):
    metric = serializers.ChoiceField(choices=SNAPSHOT_METRICS, required=False)
    center = serializers.UUIDField(required=False)
    quadrant = serializers.UUIDField(required=False)
    epi_year = serializers.IntegerField(required=False, min_value=1, max_value=9999)
    epi_week = serializers.IntegerField(required=False, min_value=1, max_value=53)


class FreezeSerializer(serializers.Serializer[Any]):
    metric = serializers.ChoiceField(choices=SNAPSHOT_METRICS)
    center = serializers.UUIDField(required=False, allow_null=True, default=None)
    quadrant = serializers.UUIDField(required=False, allow_null=True, default=None)
    epi_year = serializers.IntegerField(min_value=1, max_value=9999)
    epi_week = serializers.IntegerField(min_value=1, max_value=53)


class SnapshotSerializer(serializers.ModelSerializer[MetricSnapshot]):
    center = serializers.UUIDField(source="center_id", allow_null=True)
    quadrant = serializers.UUIDField(source="quadrant_id", allow_null=True)

    class Meta:
        model = MetricSnapshot
        fields = (
            "id",
            "metric",
            "center",
            "quadrant",
            "epi_year",
            "epi_week",
            "epi_convention",
            "numerator",
            "denominator",
            "exclusions",
            "value",
            "reason",
            "protocol_version",
            "partial",
            "cutoff",
            "revision",
            "created_by",
            "created_at",
        )
        read_only_fields = fields
