"""Typed larval dashboard figures (#457); mirrors the prevalence figure fields."""

from typing import Any

from rest_framework import serializers

from analytics.serializers import DashboardFiltersSerializer


class LarvalFigureSerializer(serializers.Serializer[Any]):
    value = serializers.FloatField(allow_null=True)
    unit = serializers.CharField()
    numerator = serializers.IntegerField(min_value=0)
    denominator = serializers.IntegerField(min_value=0)
    n = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_null=True)  # zero_denominator | protocol_not_verified
    protocol = serializers.CharField()
    partial = serializers.BooleanField()  # type: ignore[assignment]
    cutoff = serializers.DateTimeField()
    link_filters = serializers.DictField(child=serializers.CharField())


class LarvalFiguresSerializer(serializers.Serializer[Any]):
    ipp = LarvalFigureSerializer()
    icpp = LarvalFigureSerializer()
    icp = LarvalFigureSerializer()
    irp = LarvalFigureSerializer()
    breteau = LarvalFigureSerializer()


class LarvalModuleSerializer(serializers.Serializer[Any]):
    enabled = serializers.BooleanField()
    adopted_metrics = serializers.ListField(child=serializers.CharField())


class LarvalPeriodSerializer(serializers.Serializer[Any]):
    period = serializers.DateField()
    epi_week = serializers.CharField(required=False)
    surveys = serializers.IntegerField(min_value=0)
    figures = LarvalFiguresSerializer()  # type: ignore[assignment]


class LarvalDashboardSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField()
    filters = DashboardFiltersSerializer()
    module = LarvalModuleSerializer()
    surveys = serializers.IntegerField(min_value=0)
    voided = serializers.IntegerField(min_value=0)
    figures = LarvalFiguresSerializer()  # type: ignore[assignment]
    series = LarvalPeriodSerializer(many=True)
