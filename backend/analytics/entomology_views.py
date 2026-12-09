"""W53 adds a laboratory dashboard without changing the original analytics route."""

from typing import Any, cast

from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.request import Request
from rest_framework.response import Response

from analytics.entomology_selectors import (
    W53Filters,
    _previous_filters,
    block_projection,
    group_projection,
    parse_w53_filters,
    weekly_bands,
    weekly_entomology,
)
from analytics.entomology_serializers import W53DashboardSerializer, W53QuerySerializer
from analytics.permissions import ENTOMOLOGY_READ
from core.pagination import StandardPagination
from core.time import server_now
from core.views import OrgScopedViewSetMixin
from lab.independent_qa.services import numeric_read_transaction, publish_inferred_counts
from organizations.models import Center, Membership
from uploads.access import UploadActor


class BreakdownPagination(StandardPagination):
    """The center/quadrant breakdown pages independently of the block page."""

    page_query_param = "breakdown_page"


class W53DashboardViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    queryset = Center.objects.none()
    serializer_class = W53DashboardSerializer
    pagination_class = StandardPagination
    required_permissions = {"entomology": ENTOMOLOGY_READ}

    @extend_schema(parameters=[W53QuerySerializer], responses=W53DashboardSerializer, filters=False)
    def entomology(self, request: Request) -> Response:
        query = W53QuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        member = cast(Membership, request.membership)  # type: ignore[attr-defined]
        now = server_now()
        filters = parse_w53_filters(dict(query.validated_data), member.organization, now)
        actor = UploadActor(member.user, member.organization)
        with numeric_read_transaction(actor):
            dashboard = weekly_entomology(member, filters)
            page = self.paginate_queryset(dashboard.blocks)
            paginator = cast(StandardPagination, self.paginator)
            blocks = paginator.get_paginated_response(
                [block_projection(row, filters) for row in page or []]
            ).data
            breakdown = self._breakdown(dashboard.breakdown, filters)
            body = W53DashboardSerializer(
                {
                    "cutoff": now,
                    "week": filters.week,
                    "partial_week": filters.partial_week,
                    "bands": weekly_bands(member, filters, now),
                    "previous_bands": weekly_bands(member, _previous_filters(filters), now),
                    "hidden_by_qa_count": dashboard.hidden_by_qa_count,
                    "totals": dashboard.totals,
                    "previous_totals": dashboard.previous_totals,
                    "blocks": blocks,
                    "trend": dashboard.trend,
                    "breakdown": breakdown,
                }
            ).data
            publish_inferred_counts(actor, dashboard.counts, ENTOMOLOGY_READ)
        return Response(body, headers={"Cache-Control": "private, no-store"})

    def _breakdown(self, rows: QuerySet[Any], filters: W53Filters) -> dict[str, Any]:
        paginator = BreakdownPagination()
        page = paginator.paginate_queryset(rows, self.request, view=self) or []
        body = paginator.get_paginated_response(
            [group_projection(row, filters) for row in page]
        ).data
        return {"group_by": filters.group_by, **body}
