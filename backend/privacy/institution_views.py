"""Institutional read API: organization and geographic scope come exclusively from its key."""

from typing import Any, cast

from drf_spectacular.utils import OpenApiParameter, PolymorphicProxySerializer, extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from privacy import portal
from privacy.institution_authentication import InstitutionBearerAuthentication
from privacy.models import ApiKey
from privacy.portal_config import current_policy
from privacy.serializers import (
    PortalCoverageSerializer,
    PortalIndicatorsSerializer,
    PortalReleasesSerializer,
)


class InstitutionIndicatorView(APIView):
    authentication_classes = [InstitutionBearerAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes: list[Any] = []
    http_method_names = ["get"]

    @extend_schema(
        parameters=[OpenApiParameter("indicator", str, "path", enum=portal.PORTAL_INDICATORS)],
        responses={
            200: PolymorphicProxySerializer(
                component_name="InstitutionAggregate",
                serializers=[
                    PortalIndicatorsSerializer,
                    PortalReleasesSerializer,
                    PortalCoverageSerializer,
                ],
                resource_type_field_name=None,
            ),
        },
    )
    def get(self, request: Request, indicator: str) -> Response:
        key = cast(ApiKey, request.auth)
        scope = portal.PortalScope(key.center_id, key.quadrant_id)
        # Same mask and periods as the public portal (#459); the key lists the figures (ADR 191).
        policy = current_policy(key.organization)
        if indicator == "coverage":
            payload = portal.coverage(key.organization, policy, scope)
        elif indicator == "releases_by_week":
            payload = portal.releases_by_week(key.organization, policy, scope)
        else:
            payload = portal.indicators(key.organization, policy, [indicator], scope)
        return Response(payload, headers={"Cache-Control": "private, no-store"})
