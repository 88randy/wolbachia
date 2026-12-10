"""Admin API of offline map extracts (#461): list, publish a version, void a version."""

from typing import Any

from django.db.models import Prefetch, QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser
from rest_framework.request import Request
from rest_framework.response import Response

from core.views import OrgScopedViewSetMixin
from core.void_reason import VoidSerializer
from geography.map_extracts import (
    ExtractUpload,
    ExtractVoid,
    publish_extract_version,
    void_extract_version,
)
from geography.models import MapExtract, MapExtractVersion
from geography.permissions import MAP_EXTRACT_MANAGE


class MapExtractVersionSerializer(serializers.ModelSerializer[MapExtractVersion]):
    bounds = serializers.ListField(child=serializers.FloatField(), min_length=4, max_length=4)

    class Meta:
        model = MapExtractVersion
        fields = [
            "version",
            "sha256",
            "size_bytes",
            "bounds",
            "min_zoom",
            "max_zoom",
            "published_at",
            "created_by",
            "voided_at",
            "void_reason_code",
            "void_reason",
        ]
        read_only_fields = fields


class MapExtractSerializer(serializers.ModelSerializer[MapExtract]):
    versions = MapExtractVersionSerializer(many=True, read_only=True)

    class Meta:
        model = MapExtract
        fields = ["id", "code", "name", "licence", "versions"]
        read_only_fields = fields


class MapExtractUploadSerializer(serializers.Serializer[Any]):
    file = serializers.FileField()


class MapExtractViewSet(OrgScopedViewSetMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    queryset = MapExtract.objects.prefetch_related(
        Prefetch("versions", queryset=MapExtractVersion.objects.order_by("-version"))
    )
    serializer_class = MapExtractSerializer
    http_method_names = ["get", "post", "head", "options"]
    ordering = ["code"]
    lookup_value_regex = "[0-9a-f-]{36}"
    required_permissions = {
        "list": MAP_EXTRACT_MANAGE,
        "publish_version": MAP_EXTRACT_MANAGE,
        "void_version": MAP_EXTRACT_MANAGE,
    }

    def get_queryset(self) -> QuerySet[Any]:
        return super().get_queryset().order_by("code")

    @extend_schema(
        request={"multipart/form-data": MapExtractUploadSerializer},
        responses={201: MapExtractVersionSerializer},
    )
    @action(detail=True, methods=["post"], url_path="versions", parser_classes=[MultiPartParser])
    def publish_version(self, request: Request, pk: str | None = None) -> Response:
        upload = MapExtractUploadSerializer(data=request.data)
        upload.is_valid(raise_exception=True)
        version = publish_extract_version(
            ExtractUpload(
                request.organization,  # type: ignore[attr-defined]
                str(pk),
                upload.validated_data["file"],
                request.user,  # type: ignore[arg-type]
            )
        )
        return Response(MapExtractVersionSerializer(version).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=VoidSerializer, responses={200: MapExtractVersionSerializer})
    @action(detail=True, methods=["post"], url_path=r"versions/(?P<version>\d+)/void")
    def void_version(self, request: Request, pk: str | None = None, version: str = "") -> Response:
        body = VoidSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        voided = void_extract_version(
            ExtractVoid(
                organization=request.organization,  # type: ignore[attr-defined]
                actor=request.user,  # type: ignore[arg-type]
                extract_id=str(pk),
                version=int(version),
                reason_code=body.validated_data["reason_code"],
                reason=body.validated_data["reason"],
            )
        )
        return Response(MapExtractVersionSerializer(voided).data)
