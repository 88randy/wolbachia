"""Read-only larval dashboard: same action and scope as `/larval-surveys/` (no new permission)."""

from typing import cast

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.request import Request
from rest_framework.response import Response

from analytics.filters import DEFAULT_RANGE_DAYS, DashboardQuerySerializer, parse_filters
from analytics.larval_selectors import larval_dashboard
from analytics.larval_serializers import LarvalDashboardSerializer
from core.time import local_today, server_now
from core.views import OrgScopedViewSetMixin
from lab.larval.permissions import LARVAL_SURVEY_READ
from organizations.models import Membership


class LarvalDashboardViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    required_permissions = {"larval": LARVAL_SURVEY_READ}
    pagination_class = None

    @extend_schema(parameters=[DashboardQuerySerializer], responses=LarvalDashboardSerializer)
    def larval(self, request: Request) -> Response:
        query = DashboardQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        member = cast(Membership, request.membership)  # type: ignore[attr-defined]
        now = server_now()
        filters = parse_filters(
            dict(query.validated_data),
            local_today(member.organization.timezone, now),
            DEFAULT_RANGE_DAYS,
        )
        body = LarvalDashboardSerializer(larval_dashboard(member, filters, now)).data
        return Response(body, headers={"Cache-Control": "private, no-store"})
