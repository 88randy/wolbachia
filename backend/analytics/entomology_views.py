"""W53 adds a laboratory dashboard without changing the original analytics route."""

from typing import Any, cast

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.request import Request
from rest_framework.response import Response

from analytics.entomology_selectors import (
    _previous_filters,
    block_projection,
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
            body = W53DashboardSerializer(
                {
                    "cutoff": now,
                    "week": filters.week,
                    "partial_week": filters.partial_week,
                    "bands": weekly_bands(member, filters, now),
                    "previous_bands": weekly_bands(member, _previous_filters(filters), now),
                    "totals": dashboard.totals,
                    "previous_totals": dashboard.previous_totals,
                    "blocks": blocks,
                }
            ).data
            publish_inferred_counts(actor, dashboard.counts, ENTOMOLOGY_READ)
        return Response(body, headers={"Cache-Control": "private, no-store"})
