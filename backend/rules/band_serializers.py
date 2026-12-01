from typing import Any

from rest_framework import serializers

from core.serializers import OrgScopedModelSerializer
from rules.band_services import BAND_CODES, validate_band_bounds
from rules.models import BandVersion, EntomologyMetric


class EntomologyBandBoundSerializer(serializers.Serializer[Any]):
    code = serializers.ChoiceField(choices=BAND_CODES)
    lower = serializers.FloatField(min_value=0)
    upper = serializers.FloatField(min_value=0, allow_null=True)


class EntomologyBandVersionSerializer(OrgScopedModelSerializer):
    bounds = EntomologyBandBoundSerializer(many=True, read_only=True)

    class Meta:
        model = BandVersion
        fields = [
            "id",
            "metric",
            "revision",
            "protocol",
            "bounds",
            "effective_from",
            "effective_date",
            "created_at",
            "created_by",
        ]
        read_only_fields = fields


class EntomologyBandVersionCreateSerializer(OrgScopedModelSerializer):
    bounds = EntomologyBandBoundSerializer(many=True)
    effective_from = serializers.DateField()
    protocol = serializers.CharField(max_length=200, allow_blank=False, trim_whitespace=True)

    class Meta:
        model = BandVersion
        fields = ["metric", "protocol", "bounds", "effective_from"]

    def validate_bounds(self, value: list[dict[str, Any]]) -> list[dict[str, Any]]:
        validate_band_bounds(value)
        return value


class EntomologyBandQuerySerializer(serializers.Serializer[Any]):
    metric = serializers.ChoiceField(choices=EntomologyMetric.choices, required=False)
