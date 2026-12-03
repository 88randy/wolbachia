"""Bag labels: mint a batch (web, W19) and the pool of unused labels (phone download)."""

from typing import Any

from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response

from core.views import OrgScopedViewSetMixin
from field_sync.permissions import FIELD_BOOTSTRAP
from ovitraps.bag_labels import MAX_MINT, MAX_POOL, mint_bag_labels, unused_bag_labels
from ovitraps.models import BagLabel
from ovitraps.permissions import BAG_LABEL_MINT


class BagLabelSerializer(serializers.ModelSerializer[BagLabel]):
    """`id` is the QR identity: the sticker carries `wbf:1:bag:<id>`."""

    class Meta:
        model = BagLabel
        fields = ["id", "code", "created_at"]
        read_only_fields = fields


class BagLabelMintSerializer(serializers.Serializer[Any]):
    count = serializers.IntegerField(min_value=1, max_value=MAX_MINT)


class BagLabelPoolSerializer(serializers.Serializer[Any]):
    labels = BagLabelSerializer(many=True)


class BagLabelViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    """`POST /bag-labels/` registers `count` new stickers (uuid + `B-0001` code);
    `GET /bag-labels/unused/` lists the unused ones so they can be printed again."""

    queryset = BagLabel.objects.all()
    serializer_class = BagLabelMintSerializer
    pagination_class = None
    http_method_names = ["get", "post", "options"]
    required_permissions = {"create": BAG_LABEL_MINT, "unused": BAG_LABEL_MINT}

    def get_queryset(self) -> QuerySet[BagLabel]:
        if getattr(self, "swagger_fake_view", False):
            return BagLabel.objects.none()
        return unused_bag_labels(self.request.organization)  # type: ignore[attr-defined]

    @extend_schema(responses=BagLabelPoolSerializer)
    @action(detail=False, methods=["get"])
    def unused(self, request: Request) -> Response:
        labels = list(self.get_queryset()[:MAX_POOL])
        return Response(BagLabelPoolSerializer({"labels": labels}).data)

    @extend_schema(request=BagLabelMintSerializer, responses={201: BagLabelPoolSerializer})
    def create(self, request: Request) -> Response:
        body = BagLabelMintSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        labels = mint_bag_labels(
            request.organization,  # type: ignore[attr-defined]
            request.user,  # type: ignore[arg-type]
            body.validated_data["count"],
        )
        return Response(BagLabelPoolSerializer({"labels": labels}).data, status=201)


class FieldBagLabelViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    """`GET /field/bag-labels/`: unused labels a phone keeps to resolve a scan or code offline."""

    queryset = BagLabel.objects.all()
    serializer_class = BagLabelPoolSerializer
    pagination_class = None
    required_permissions = {"list": FIELD_BOOTSTRAP}

    def get_queryset(self) -> QuerySet[BagLabel]:
        if getattr(self, "swagger_fake_view", False):
            return BagLabel.objects.none()
        return unused_bag_labels(self.request.organization)  # type: ignore[attr-defined]

    @extend_schema(responses=BagLabelPoolSerializer)
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        labels = list(self.get_queryset()[:MAX_POOL])
        return Response(BagLabelPoolSerializer({"labels": labels}).data)
