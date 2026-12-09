"""W53 laboratory dashboard contract; legacy analytics responses stay independent."""

from typing import Any

from rest_framework import serializers

from analytics.entomology_selectors import DEFAULT_TREND_WEEKS, GROUP_FIELDS
from core.pagination import MAX_PAGE_SIZE
from rules.band_serializers import EntomologyBandVersionSerializer

MAX_TREND_WEEKS = 26


class W53QuerySerializer(serializers.Serializer[Any]):
    week = serializers.RegexField(r"^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$", required=False)
    center = serializers.UUIDField(required=False)
    quadrant = serializers.UUIDField(required=False)
    page = serializers.IntegerField(min_value=1, required=False)
    page_size = serializers.IntegerField(min_value=1, max_value=MAX_PAGE_SIZE, required=False)
    weeks = serializers.IntegerField(
        min_value=1, max_value=MAX_TREND_WEEKS, default=DEFAULT_TREND_WEEKS
    )
    group_by = serializers.ChoiceField(choices=list(GROUP_FIELDS), default="quadrant")
    breakdown_page = serializers.IntegerField(min_value=1, required=False)


class W53MetricSerializer(serializers.Serializer[Any]):
    value = serializers.FloatField(allow_null=True)
    numerator = serializers.IntegerField(min_value=0)
    denominator = serializers.IntegerField(min_value=0)
    reason = serializers.ChoiceField(choices=["zero_denominator"], allow_null=True)


class W53LinkFiltersSerializer(serializers.Serializer[Any]):
    week = serializers.CharField()
    center = serializers.UUIDField(required=False)
    quadrant = serializers.UUIDField(required=False)


class W53CountsSerializer(serializers.Serializer[Any]):
    counted = serializers.IntegerField(min_value=0)
    positive = serializers.IntegerField(min_value=0)
    eggs = serializers.IntegerField(min_value=0)
    excluded = serializers.IntegerField(min_value=0)
    missing_count = serializers.IntegerField(min_value=0)
    eggs_per_counted = W53MetricSerializer()
    link_filters = W53LinkFiltersSerializer()


class W53BlockSerializer(W53CountsSerializer):
    block_id = serializers.UUIDField()
    block_code = serializers.CharField()
    quadrant_id = serializers.UUIDField()
    quadrant_code = serializers.CharField()


class W53BlockPageSerializer(serializers.Serializer[Any]):
    count = serializers.IntegerField(min_value=0)
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = W53BlockSerializer(many=True)


class W53TrendWeekSerializer(W53CountsSerializer):
    week = serializers.CharField()
    partial_week = serializers.BooleanField()
    readings = serializers.IntegerField(min_value=0)


class W53GroupSerializer(W53CountsSerializer):
    group_id = serializers.UUIDField()
    group_code = serializers.CharField()


class W53BreakdownPageSerializer(serializers.Serializer[Any]):
    group_by = serializers.ChoiceField(choices=list(GROUP_FIELDS))
    count = serializers.IntegerField(min_value=0)
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = W53GroupSerializer(many=True)


class W53DashboardSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField()
    week = serializers.CharField()
    partial_week = serializers.BooleanField()
    bands = EntomologyBandVersionSerializer(many=True)
    previous_bands = EntomologyBandVersionSerializer(many=True)
    hidden_by_qa_count = serializers.IntegerField(min_value=0)
    totals = W53CountsSerializer()
    previous_totals = W53CountsSerializer(allow_null=True)
    blocks = W53BlockPageSerializer()
    trend = W53TrendWeekSerializer(many=True)
    breakdown = W53BreakdownPageSerializer()
