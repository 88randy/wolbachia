"""Uniform current dashboard figures and their reproducible list links."""

from typing import Any

from rest_framework import serializers

from analytics.prevalence_serializers import PrevalenceTargetSerializer, WilsonIntervalSerializer
from analytics.serializers import DashboardFiltersSerializer


class FigureSerializer(serializers.Serializer[Any]):
    value = serializers.FloatField(allow_null=True)
    unit = serializers.CharField()
    numerator = serializers.FloatField(allow_null=True)
    denominator = serializers.FloatField(allow_null=True)
    reason = serializers.CharField(allow_null=True)
    exclusions = serializers.DictField(child=serializers.IntegerField(min_value=0))
    bands = serializers.ListField(child=serializers.JSONField(), max_length=0)
    partial = serializers.BooleanField()  # type: ignore[assignment]
    cutoff = serializers.DateTimeField()
    link_filters = serializers.DictField(child=serializers.CharField())
    numerator_link_filters = serializers.DictField(child=serializers.CharField(), required=False)
    denominator_link_filters = serializers.DictField(child=serializers.CharField(), required=False)
    source_endpoint = serializers.CharField(allow_null=True, required=False)
    denominator_source_endpoint = serializers.CharField(required=False)
    temporal_basis = serializers.CharField(required=False)
    n = serializers.IntegerField(min_value=0, required=False)
    confidence_interval = WilsonIntervalSerializer(required=False)
    internal_target = PrevalenceTargetSerializer(required=False)


class OperationsDashboardSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField()
    filters = DashboardFiltersSerializer()
    figures = serializers.DictField(child=FigureSerializer())
