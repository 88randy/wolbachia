"""Frozen weekly figures: list with server-side filters, and freeze (append a revision)."""

from typing import Any

from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.request import Request
from rest_framework.response import Response

from analytics import services
from analytics.models import MetricSnapshot
from analytics.permissions import SNAPSHOT_FREEZE, SNAPSHOT_READ
from analytics.services import readable_snapshots
from analytics.snapshot_serializers import (
    FreezeSerializer,
    SnapshotQuerySerializer,
    SnapshotSerializer,
)
from core.pagination import StandardPagination
from core.views import OrgScopedViewSetMixin
from organizations.services import effective_scope


class MetricSnapshotViewSet(
    OrgScopedViewSetMixin, mixins.ListModelMixin, viewsets.GenericViewSet[Any]
):
    queryset = MetricSnapshot.objects.all()
    serializer_class = SnapshotSerializer
    http_method_names = ["get", "post", "head", "options"]
    pagination_class = StandardPagination
    required_permissions = {"list": SNAPSHOT_READ, "create": SNAPSHOT_FREEZE}

    def get_queryset(self) -> QuerySet[MetricSnapshot]:
        if getattr(self, "swagger_fake_view", False) or self.action != "list":
            return MetricSnapshot.objects.none()
        # The mixin applies `analytics.snapshot.read`; each metric also needs its source grants.
        rows: QuerySet[MetricSnapshot] = readable_snapshots(
            super().get_queryset(),
            effective_scope(self.request.membership),  # type: ignore[attr-defined]
        )
        query = SnapshotQuerySerializer(data=self.request.query_params)
        query.is_valid(raise_exception=True)
        for name, value in query.validated_data.items():
            rows = rows.filter(**{f"{name}_id" if name in ("center", "quadrant") else name: value})
        return rows.order_by("-epi_year", "-epi_week", "metric", "-revision", "pk")

    @extend_schema(parameters=[SnapshotQuerySerializer])
    def list(self, request: Request, *args: Any, **kwargs: Any) -> Response:  # noqa: ANN401 -- DRF protocol
        response = super().list(request, *args, **kwargs)
        response["Cache-Control"] = "private, no-store"
        return response

    @extend_schema(request=FreezeSerializer, responses={201: SnapshotSerializer})
    def create(self, request: Request) -> Response:
        payload = FreezeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        snapshot = services.freeze_metric(
            request.membership,  # type: ignore[attr-defined]
            **payload.validated_data,
        )
        return Response(
            SnapshotSerializer(snapshot).data,
            status=status.HTTP_201_CREATED,
            headers={"Cache-Control": "private, no-store"},
        )
