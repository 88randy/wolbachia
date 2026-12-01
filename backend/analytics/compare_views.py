"""Typed, paged comparison and operations routes; legacy analytics shapes stay stable."""

from typing import Any, cast

from drf_spectacular.utils import extend_schema
from rest_framework import serializers, viewsets
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from analytics.compare_selectors import (
    COMPARISON_METRICS,
    comparison_groups,
    comparison_row,
    grouped_figures,
    metric_permission,
    previous_filters,
)
from analytics.figure_serializers import FigureSerializer, OperationsDashboardSerializer
from analytics.filters import DashboardQuerySerializer, parse_filters
from analytics.operations_selectors import operations_dashboard
from analytics.permissions import OPERATIONS_READ
from analytics.serializers import DashboardFiltersSerializer
from core.pagination import MAX_PAGE_SIZE, StandardPagination
from core.time import local_today, server_now
from core.views import OrgScopedViewSetMixin
from organizations.models import Membership
from organizations.services import effective_scope

DEFAULT_DAYS = 28


class FigureComparisonQuerySerializer(DashboardQuerySerializer):
    metric = serializers.ChoiceField(choices=COMPARISON_METRICS)
    group_by = serializers.ChoiceField(choices=("center", "quadrant"), default="quadrant")
    page = serializers.IntegerField(required=False, min_value=1)
    page_size = serializers.IntegerField(required=False, min_value=1, max_value=MAX_PAGE_SIZE)


class FigureComparisonRowSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    center_id = serializers.UUIDField()
    center_name = serializers.CharField()
    quadrant_id = serializers.UUIDField(allow_null=True)
    quadrant_code = serializers.CharField(allow_null=True)
    figure = FigureSerializer()
    previous_figure = FigureSerializer()
    previous_value = serializers.FloatField(allow_null=True)
    delta = serializers.FloatField(allow_null=True)


class FigureComparisonSerializer(serializers.Serializer[Any]):
    cutoff = serializers.DateTimeField()
    metric = serializers.ChoiceField(choices=COMPARISON_METRICS)
    group_by = serializers.ChoiceField(choices=("center", "quadrant"))
    filters = DashboardFiltersSerializer()
    previous_filters = DashboardFiltersSerializer()
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = FigureComparisonRowSerializer(many=True)


class FigureComparisonPermission(BasePermission):
    def has_permission(self, request: Request, view: APIView) -> bool:
        member = getattr(request, "membership", None)
        metric = request.query_params.get("metric", "")
        if member is None:
            return False
        if metric not in COMPARISON_METRICS:
            return bool(
                effective_scope(member).permissions & {OPERATIONS_READ, "analytics.wolbachia.read"}
            )
        return effective_scope(member).allows(metric_permission(metric))


class FigureDashboardViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    required_permissions = {"operations": OPERATIONS_READ}
    pagination_class = StandardPagination

    def get_permissions(self) -> list[Any]:
        if getattr(self, "action", None) == "compare":
            return [IsAuthenticated(), FigureComparisonPermission()]
        return list(super().get_permissions())

    @extend_schema(
        parameters=[DashboardQuerySerializer],
        responses=OperationsDashboardSerializer,
        filters=False,
    )
    def operations(self, request: Request) -> Response:
        query = DashboardQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        member = cast(Membership, request.membership)  # type: ignore[attr-defined]
        now = server_now()
        filters = parse_filters(
            dict(query.validated_data), local_today(member.organization.timezone, now), DEFAULT_DAYS
        )
        body = OperationsDashboardSerializer(operations_dashboard(member, filters, now)).data
        return Response(body, headers={"Cache-Control": "private, no-store"})

    @extend_schema(
        parameters=[FigureComparisonQuerySerializer],
        responses=FigureComparisonSerializer,
        filters=False,
    )
    def compare(self, request: Request) -> Response:
        query = FigureComparisonQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        values = query.validated_data
        member = cast(Membership, request.membership)  # type: ignore[attr-defined]
        now = server_now()
        filters = parse_filters(
            dict(values), local_today(member.organization.timezone, now), DEFAULT_DAYS
        )
        before = previous_filters(filters)
        selection = values["metric"], values["group_by"]
        groups = comparison_groups(member, filters, selection)
        page = self.paginate_queryset(groups)
        current = grouped_figures(member, filters, (*selection, now))
        previous = grouped_figures(member, before, (*selection, now))
        rows = [
            comparison_row(group, (member, filters, values["metric"], now), (current, previous))
            for group in page or []
        ]
        body = {
            **self.get_paginated_response(rows).data,
            "cutoff": now,
            "metric": values["metric"],
            "group_by": values["group_by"],
            "filters": filters.echo(),
            "previous_filters": before.echo(),
        }
        return Response(
            FigureComparisonSerializer(body).data, headers={"Cache-Control": "private, no-store"}
        )
