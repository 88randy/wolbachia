"""Read-only prevalence endpoint; the source selector owns action-scope intersection."""

from typing import cast

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.request import Request
from rest_framework.response import Response

from analytics.filters import DEFAULT_RANGE_DAYS, DashboardQuerySerializer, parse_filters
from analytics.permissions import WOLBACHIA_READ
from analytics.prevalence_selectors import prevalence_dashboard
from analytics.prevalence_serializers import PrevalenceDashboardSerializer
from core.time import local_today, server_now
from core.views import OrgScopedViewSetMixin
from organizations.models import Membership


class PrevalenceDashboardViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    required_permissions = {"prevalence": WOLBACHIA_READ}
    pagination_class = None

    @extend_schema(parameters=[DashboardQuerySerializer], responses=PrevalenceDashboardSerializer)
    def prevalence(self, request: Request) -> Response:
        query = DashboardQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        member = cast(Membership, request.membership)  # type: ignore[attr-defined]
        now = server_now()
        filters = parse_filters(
            dict(query.validated_data),
            local_today(member.organization.timezone, now),
            DEFAULT_RANGE_DAYS,
        )
        body = PrevalenceDashboardSerializer(prevalence_dashboard(member, filters, now)).data
        return Response(body, headers={"Cache-Control": "private, no-store"})
