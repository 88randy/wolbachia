"""Thin scan endpoints (#454): validate the body, delegate to the locked writers."""

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework import serializers, viewsets
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle, ScopedRateThrottle

from core.views import OrgScopedViewSetMixin
from inventory.location_counts import CountCommand, count_location
from inventory.models import LocationCount, StockPutaway
from inventory.permissions import STOCK_COUNT, STOCK_PUTAWAY
from inventory.putaway import PutawayCommand, put_away
from inventory.stock_scan import CODE_MAX_LENGTH, MAX_SCANNED_CODES
from uploads.access import actor_from_request

PUTAWAY_STATUSES = ("moved", "already_there", "rejected")


class ScanCodeListField(serializers.ListField):  # type: ignore[type-arg]
    def __init__(self) -> None:
        super().__init__(
            child=serializers.CharField(max_length=CODE_MAX_LENGTH, trim_whitespace=True),
            allow_empty=False,
            max_length=MAX_SCANNED_CODES,
        )


class PutawayRequestSerializer(serializers.Serializer[Any]):
    client_uuid = serializers.UUIDField()
    location_code = serializers.CharField(max_length=50)
    unit_codes = ScanCodeListField()


class PutawayResultSerializer(serializers.Serializer[Any]):
    code = serializers.CharField()
    status = serializers.ChoiceField(choices=PUTAWAY_STATUSES)
    reason = serializers.CharField(allow_null=True)
    params = serializers.DictField()


class PutawayResponseSerializer(serializers.Serializer[Any]):
    client_uuid = serializers.UUIDField()
    results = PutawayResultSerializer(many=True)


class CountUnitSerializer(serializers.Serializer[Any]):
    lot_id = serializers.UUIDField()
    lot_code = serializers.CharField()
    piece_id = serializers.UUIDField(allow_null=True)
    piece_code = serializers.CharField(allow_null=True)
    quantity = serializers.CharField()
    unit = serializers.CharField()


class CountUnexpectedSerializer(serializers.Serializer[Any]):
    lot_id = serializers.UUIDField()
    piece_id = serializers.UUIDField(allow_null=True)
    code = serializers.CharField()


class CountRequestSerializer(serializers.Serializer[Any]):
    client_uuid = serializers.UUIDField()
    location_code = serializers.CharField(max_length=50)
    scanned_codes = ScanCodeListField()
    # A preview computes the partition without recording anything ("Cerrar conteo" records).
    preview = serializers.BooleanField(default=False)


class CountResponseSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField(required=False)
    is_closed = serializers.BooleanField()
    difference_count = serializers.IntegerField(required=False)
    expected = CountUnitSerializer(many=True)
    found = CountUnitSerializer(many=True)
    missing = CountUnitSerializer(many=True)
    unexpected = CountUnexpectedSerializer(many=True)
    unrecognized = serializers.ListField(child=serializers.CharField())
    ignored = serializers.ListField(child=serializers.CharField())


class ScanViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    http_method_names = ["post", "options"]
    throttle_scope = "inventory_scan"

    def get_throttles(self) -> list[BaseThrottle]:
        return [*super().get_throttles(), ScopedRateThrottle()]


class PutawayViewSet(ScanViewSet):
    queryset = StockPutaway.objects.none()
    serializer_class = PutawayRequestSerializer
    required_permissions = {"create": STOCK_PUTAWAY}

    @extend_schema(
        request=PutawayRequestSerializer,
        responses={201: PutawayResponseSerializer, 200: PutawayResponseSerializer},
    )
    def create(self, request: Request) -> Response:
        body = PutawayRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        outcome = put_away(
            actor_from_request(request),
            PutawayCommand(data["client_uuid"], data["location_code"], tuple(data["unit_codes"])),
        )
        return Response(
            {"client_uuid": data["client_uuid"], "results": outcome.results},
            status=200 if outcome.is_replay else 201,
        )


class LocationCountViewSet(ScanViewSet):
    queryset = LocationCount.objects.none()
    serializer_class = CountRequestSerializer
    required_permissions = {"create": STOCK_COUNT}

    @extend_schema(
        request=CountRequestSerializer,
        responses={201: CountResponseSerializer, 200: CountResponseSerializer},
    )
    def create(self, request: Request) -> Response:
        body = CountRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        outcome = count_location(
            actor_from_request(request),
            CountCommand(
                data["client_uuid"],
                data["location_code"],
                tuple(data["scanned_codes"]),
                data["preview"],
            ),
        )
        # A preview records nothing: 200. A new closed count is 201; a replay is 200.
        status = 201 if outcome.is_closed and not outcome.is_replay else 200
        return Response({**outcome.result, "is_closed": outcome.is_closed}, status=status)
