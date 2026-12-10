"""Map views API (#462 S1): list the current views and append a new one (`organization.update`)."""

from typing import Any
from uuid import UUID

from django.db.models import OuterRef, QuerySet, Subquery
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.request import Request
from rest_framework.response import Response

from core.views import OrgScopedViewSetMixin
from geography.map_views import MapViewInput, record_map_view
from geography.models import MapViewVersion
from organizations.models import Membership
from organizations.scope import contains
from organizations.services import effective_scope

ORGANIZATION_UPDATE = "organization.update"


class MapViewSerializer(serializers.ModelSerializer[MapViewVersion]):
    """`center` null is the organization's view. Ranges are WGS84 degrees and web zoom levels."""

    longitude = serializers.FloatField(min_value=-180, max_value=180)
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    zoom = serializers.FloatField(min_value=0, max_value=22)
    center = serializers.UUIDField(source="center_id", required=False, allow_null=True)
    bounds = serializers.ListField(
        child=serializers.FloatField(),
        min_length=4,
        max_length=4,
        required=False,
        allow_null=True,
    )

    class Meta:
        model = MapViewVersion
        fields = ["id", "center", "longitude", "latitude", "zoom", "bounds", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_bounds(self, value: list[float] | None) -> list[float] | None:
        if value is None:
            return None
        west, south, east, north = value
        if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
            raise serializers.ValidationError("Invalid bounds.", code="invalid_bounds")
        return value


def _require_grant(membership: Membership, center_id: UUID | None) -> None:
    """The organization view needs an all-centers grant; a center view, a grant covering it."""
    for codes, scope in effective_scope(membership).grants:
        centers = scope["centers"]
        if ORGANIZATION_UPDATE in codes and (
            centers["mode"] == "all" if center_id is None else contains(centers, str(center_id))
        ):
            return
    if center_id is None:
        raise PermissionDenied
    raise NotFound


class MapViewViewSet(
    OrgScopedViewSetMixin, mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet
):
    """Current view of the organization and of each center that has one; writes append a row."""

    queryset = MapViewVersion.objects.all()
    serializer_class = MapViewSerializer
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {"list": ORGANIZATION_UPDATE, "create": ORGANIZATION_UPDATE}

    def get_queryset(self) -> QuerySet[Any]:
        latest = (
            MapViewVersion.objects.filter(
                organization_id=OuterRef("organization_id"), center_id=OuterRef("center_id")
            )
            .order_by("-created_at")
            .values("pk")[:1]
        )
        # `center_id = NULL` never matches in SQL: the organization row is found separately.
        shared = (
            MapViewVersion.objects.filter(
                organization_id=OuterRef("organization_id"), center__isnull=True
            )
            .order_by("-created_at")
            .values("pk")[:1]
        )
        queryset = super().get_queryset()
        return (
            queryset.filter(center__isnull=False, pk=Subquery(latest))
            | queryset.filter(center__isnull=True, pk=Subquery(shared))
        ).order_by("center__code")

    @extend_schema(request=MapViewSerializer, responses={201: MapViewSerializer})
    def create(self, request: Request, *args: object, **kwargs: object) -> Response:
        body = MapViewSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        values = body.validated_data
        center_id = values.get("center_id")
        _require_grant(request.membership, center_id)  # type: ignore[attr-defined]
        row = record_map_view(
            MapViewInput(
                organization=request.organization,  # type: ignore[attr-defined]
                author=request.user,  # type: ignore[arg-type]
                center_id=center_id,
                longitude=values["longitude"],
                latitude=values["latitude"],
                zoom=values["zoom"],
                bounds=values.get("bounds"),
            )
        )
        return Response(MapViewSerializer(row).data, status=status.HTTP_201_CREATED)
