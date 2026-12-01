"""Typed B-26 prevalence figures, including reproducible source-list filters."""

from typing import Any

from rest_framework import serializers

from analytics.serializers import DashboardFiltersSerializer


class PrevalenceLinksSerializer(serializers.Serializer[Any]):
    dashboard = serializers.ChoiceField(choices=["prevalence"])
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    center = serializers.UUIDField(required=False)
    quadrant = serializers.UUIDField(required=False)
    cohort_status = serializers.ChoiceField(choices=["valid", "positive"])


class PrevalenceExclusionsSerializer(serializers.Serializer[Any]):
    invalid = serializers.IntegerField(min_value=0)
    disputed = serializers.IntegerField(min_value=0)
    unreceived = serializers.IntegerField(min_value=0)
    missing_result = serializers.IntegerField(min_value=0)
    voided = serializers.IntegerField(min_value=0)
    unapplied = serializers.IntegerField(min_value=0)


class WilsonIntervalSerializer(serializers.Serializer[Any]):
    method = serializers.CharField()
    level = serializers.FloatField()
    lower = serializers.FloatField(allow_null=True)
    upper = serializers.FloatField(allow_null=True)


class PrevalenceTargetSerializer(serializers.Serializer[Any]):
    value = serializers.IntegerField()
    unit = serializers.CharField()
    informational = serializers.BooleanField()
    version = serializers.CharField()


class PrevalenceMetricSerializer(serializers.Serializer[Any]):
    value = serializers.FloatField(allow_null=True)
    unit = serializers.CharField()
    numerator = serializers.IntegerField(min_value=0)
    denominator = serializers.IntegerField(min_value=0)
    n = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_null=True)
    exclusions = PrevalenceExclusionsSerializer()
    bands = serializers.ListField(child=serializers.JSONField(), max_length=0)
    partial = serializers.BooleanField()  # type: ignore[assignment]
    cutoff = serializers.DateTimeField()
    link_filters = PrevalenceLinksSerializer()
    numerator_link_filters = PrevalenceLinksSerializer()
    confidence_interval = WilsonIntervalSerializer()
    internal_target = PrevalenceTargetSerializer()


class PrevalencePeriodSerializer(serializers.Serializer[Any]):
    period = serializers.DateField()
    epi_week = serializers.CharField(required=False)
    metric = PrevalenceMetricSerializer()


class PrevalenceDashboardSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField()
    filters = DashboardFiltersSerializer()
    metric = PrevalenceMetricSerializer()
    series = PrevalencePeriodSerializer(many=True)
