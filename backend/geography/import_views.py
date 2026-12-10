"""Bulk quadrant import API (#462 S2): staged GeoJSON upload, read back, explicit apply."""

from typing import Any, cast

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from core.views import OrgScopedViewSetMixin
from geography.imports import ImportApplication, ImportUpload, apply_import, stage_import
from geography.models import QuadrantImport
from geography.permissions import QUADRANT_PUBLISH
from geography.serializers import GeographyRelatedField, PolygonField
from organizations.models import Center, Membership


class QuadrantImportUploadThrottle(UserRateThrottle):
    scope = "quadrant_import_upload"


class QuadrantImportFeatureSerializer(serializers.Serializer[Any]):
    index = serializers.IntegerField()
    code = serializers.CharField(allow_blank=True)
    outcome = serializers.ChoiceField(choices=["valid", "invalid"])
    error_code = serializers.CharField(allow_null=True)
    params = serializers.DictField()
    geometry = PolygonField(allow_null=True)


class QuadrantImportSerializer(serializers.ModelSerializer[QuadrantImport]):
    center_code = serializers.CharField(source="center.code")
    revision = serializers.IntegerField(source="base_revision")
    features = QuadrantImportFeatureSerializer(source="feature_results", many=True)
    applied_at = serializers.SerializerMethodField()
    quadrant_version_ids = serializers.SerializerMethodField()

    class Meta:
        model = QuadrantImport
        fields = [
            "id",
            "center",
            "center_code",
            "status",
            "revision",
            "source_name",
            "source_sha256",
            "source_size_bytes",
            "created_at",
            "created_by",
            "features",
            "applied_at",
            "quadrant_version_ids",
        ]
        read_only_fields = fields

    def get_applied_at(self, instance: QuadrantImport) -> str | None:
        application = getattr(instance, "application", None)
        return application.created_at.isoformat() if application else None

    def get_quadrant_version_ids(self, instance: QuadrantImport) -> list[str]:
        application = getattr(instance, "application", None)
        return list(application.quadrant_version_ids) if application else []


class QuadrantImportUploadSerializer(serializers.Serializer[Any]):
    center = GeographyRelatedField(queryset=Center.objects.all())
    file = serializers.FileField()
    code_property = serializers.CharField(max_length=100, default="code")


class QuadrantImportApplySerializer(serializers.Serializer[Any]):
    expected_revision = serializers.IntegerField(min_value=0)


class QuadrantImportViewSet(
    OrgScopedViewSetMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = QuadrantImport.objects.select_related("center", "application")
    serializer_class = QuadrantImportSerializer
    http_method_names = ["get", "post", "head", "options"]
    lookup_value_regex = "[0-9a-f-]{36}"
    parser_classes = [MultiPartParser]
    required_permissions = {
        "create": QUADRANT_PUBLISH,
        "retrieve": QUADRANT_PUBLISH,
        "apply": QUADRANT_PUBLISH,
    }

    @property
    def membership(self) -> Membership:
        return cast(Membership, self.request.membership)  # type: ignore[attr-defined]

    def get_throttles(self) -> list[Any]:
        if self.action == "create":
            return [QuadrantImportUploadThrottle()]
        return super().get_throttles()

    @extend_schema(
        request={"multipart/form-data": QuadrantImportUploadSerializer},
        responses={201: QuadrantImportSerializer},
    )
    def create(self, request: Request, *args: object, **kwargs: object) -> Response:
        payload = QuadrantImportUploadSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        fields = payload.validated_data
        staged = stage_import(
            ImportUpload(self.membership, fields["center"], fields["file"], fields["code_property"])
        )
        return Response(QuadrantImportSerializer(staged).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=QuadrantImportApplySerializer, responses={201: QuadrantImportSerializer})
    @action(detail=True, methods=["post"], parser_classes=[JSONParser])
    def apply(self, request: Request, pk: str | None = None) -> Response:
        staged = self.get_object()
        payload = QuadrantImportApplySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        apply_import(
            ImportApplication(
                self.membership, staged.pk, payload.validated_data["expected_revision"]
            )
        )
        refreshed = self.get_queryset().get(pk=staged.pk)
        return Response(QuadrantImportSerializer(refreshed).data, status=status.HTTP_201_CREATED)
