"""Holiday calendars (#462 S5): organization overlays, country sets (platform) and business days."""

from typing import Any, cast

from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from accounts.models import User
from core.authentication import ApiSessionAuthentication
from core.views import OrgScopedViewSetMixin
from holidays import business_days
from holidays.models import HolidayCalendarVersion
from holidays.serializers import (
    BusinessDaysQuerySerializer,
    BusinessDaysSerializer,
    CountryHolidayCalendarWriteSerializer,
    CountryQuerySerializer,
    HolidayCalendarVersionSerializer,
    HolidayCalendarWriteSerializer,
    OrganizationHolidayCalendarsSerializer,
)
from holidays.services import current_versions, save_version
from organizations.models import Organization
from platform_admin.permissions import IsPlatformAdmin
from platform_admin.views import PlatformViewMixin

READ = "organization.read"
UPDATE = "organization.update"


@method_decorator(never_cache, name="dispatch")
class HolidayCalendarViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    """`/holiday-calendars/`: the organization's local holidays; its country set is read-only."""

    queryset = HolidayCalendarVersion.objects.all()
    serializer_class = HolidayCalendarVersionSerializer
    http_method_names = ["get", "head", "post", "options"]
    pagination_class = None
    required_permissions = {"overview": READ, "create": UPDATE}

    @extend_schema(responses=OrganizationHolidayCalendarsSerializer)
    def overview(self, request: Request) -> Response:
        organization = cast(Organization, request.organization)  # type: ignore[attr-defined]
        national = HolidayCalendarVersion.objects.filter(
            organization__isnull=True, country=organization.country
        )
        body = {
            "country": organization.country,
            "national": current_versions(national),
            "local": current_versions(self.get_queryset()),
        }
        return Response(OrganizationHolidayCalendarsSerializer(body).data)

    @extend_schema(
        request=HolidayCalendarWriteSerializer, responses={201: HolidayCalendarVersionSerializer}
    )
    def create(self, request: Request) -> Response:
        payload = HolidayCalendarWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = save_version(
            cast(User, request.user),
            payload.validated_data,
            request.organization,  # type: ignore[attr-defined]
        )
        return Response(HolidayCalendarVersionSerializer(row).data, status=status.HTTP_201_CREATED)


@method_decorator(never_cache, name="dispatch")
class BusinessDaysViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    """`GET /business-days/?from=&add=`: a read-only helper; the server never trusts its answer."""

    queryset = HolidayCalendarVersion.objects.all()
    serializer_class = BusinessDaysSerializer
    pagination_class = None
    required_permissions = {"overview": READ}

    @extend_schema(parameters=[BusinessDaysQuerySerializer], responses=BusinessDaysSerializer)
    def overview(self, request: Request) -> Response:
        query = BusinessDaysQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        start, days = query.validated_data["from"], query.validated_data["add"]
        result = business_days.add(request.organization, start, days)  # type: ignore[attr-defined]
        return Response(BusinessDaysSerializer({"from": start, "add": days, "date": result}).data)


@method_decorator(never_cache, name="dispatch")
class PlatformHolidayCalendarViewSet(PlatformViewMixin, viewsets.GenericViewSet[Any]):
    """`/platform/holiday-calendars/`: the per-country sets, kept by platform admins."""

    authentication_classes = [ApiSessionAuthentication]
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    serializer_class = HolidayCalendarVersionSerializer
    pagination_class = None
    http_method_names = ["get", "head", "post", "options"]

    @extend_schema(
        parameters=[CountryQuerySerializer], responses=HolidayCalendarVersionSerializer(many=True)
    )
    def list(self, request: Request) -> Response:
        query = CountryQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        rows = HolidayCalendarVersion.objects.filter(organization__isnull=True)
        if country := query.validated_data.get("country"):
            rows = rows.filter(country=country)
        return Response(HolidayCalendarVersionSerializer(current_versions(rows), many=True).data)

    @extend_schema(
        request=CountryHolidayCalendarWriteSerializer,
        responses={201: HolidayCalendarVersionSerializer},
    )
    def create(self, request: Request) -> Response:
        payload = CountryHolidayCalendarWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = save_version(cast(User, request.user), payload.validated_data)
        return Response(HolidayCalendarVersionSerializer(row).data, status=status.HTTP_201_CREATED)
