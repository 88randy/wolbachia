"""Thin session/CSRF views; row scope comes from the shared mixin, rules from services."""

from typing import Any

from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response

from core.pagination import StandardPagination
from core.views import OrgScopedViewSetMixin
from lab.larval import selectors, services
from lab.larval.models import LarvalSurvey
from lab.larval.permissions import (
    LARVAL_MODULE_ENABLE,
    LARVAL_SURVEY_CREATE,
    LARVAL_SURVEY_READ,
    LARVAL_SURVEY_VOID,
)
from lab.larval.protocols import BANDED_METRICS, METRICS, PROTOCOL_CODE, SPECIES
from lab.larval.serializers import (
    LarvalModuleStateSerializer,
    LarvalModuleWriteSerializer,
    LarvalProtocolSerializer,
    SurveyQuerySerializer,
    SurveySerializer,
    SurveyVoidSerializer,
    SurveyWriteSerializer,
)

NO_STORE = {"Cache-Control": "private, no-store"}


def _module_body(state: services.ModuleState) -> dict[str, Any]:
    return {
        "enabled": state.enabled,
        "adopted_metrics": list(state.adopted_metrics),
        "since": state.since,
    }


class LarvalSurveyViewSet(
    OrgScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet[Any],
):
    queryset = LarvalSurvey.objects.none()
    serializer_class = SurveySerializer
    http_method_names = ["get", "post", "head", "options"]
    pagination_class = StandardPagination
    code_lookup_field = "code"
    required_permissions = {
        "list": LARVAL_SURVEY_READ,
        "retrieve": LARVAL_SURVEY_READ,
        "create": LARVAL_SURVEY_CREATE,
        "void": LARVAL_SURVEY_VOID,
    }

    def get_queryset(self) -> QuerySet[LarvalSurvey]:
        if getattr(self, "swagger_fake_view", False):
            return self.queryset.none()
        rows: QuerySet[LarvalSurvey] = LarvalSurvey.objects.for_org(
            self.request.organization  # type: ignore[attr-defined]
        ).select_related("void")
        rows = self._scoped(rows)
        if self.action != "list":
            return rows
        query = SurveyQuerySerializer(data=self.request.query_params)
        query.is_valid(raise_exception=True)
        values = query.validated_data
        for name in ("center", "quadrant"):
            if name in values:
                rows = rows.filter(**{f"{name}_id": values[name]})
        for name in ("species", "protocol"):
            if name in values:
                rows = rows.filter(**{name: values[name]})
        if "date_from" in values:
            rows = rows.filter(surveyed_on__gte=values["date_from"])
        if "date_to" in values:
            rows = rows.filter(surveyed_on__lte=values["date_to"])
        if not values["include_voided"]:
            rows = rows.filter(void__isnull=True)
        return rows.order_by(values["ordering"], "pk")

    def _scoped(self, rows: QuerySet[LarvalSurvey]) -> QuerySet[LarvalSurvey]:
        from organizations.selectors import filter_by_effective_scope

        permission = self.required_permissions[self.action]
        return filter_by_effective_scope(rows, self.request.membership, permission)  # type: ignore[attr-defined]

    def _project(self, rows: list[LarvalSurvey]) -> list[dict[str, Any]]:
        organization = self.request.organization  # type: ignore[attr-defined]
        return selectors.projections(rows, organization, services.module_state(organization))

    @extend_schema(parameters=[SurveyQuerySerializer])
    def list(self, request: Request, *args: Any, **kwargs: Any) -> Response:  # noqa: ANN401 -- DRF protocol
        page = self.paginate_queryset(self.filter_queryset(self.get_queryset())) or []
        body = self.get_serializer(self._project(list(page)), many=True).data
        response = self.get_paginated_response(body)
        response["Cache-Control"] = "private, no-store"
        return response

    def retrieve(self, request: Request, *args: Any, **kwargs: Any) -> Response:  # noqa: ANN401 -- DRF protocol
        row = self.get_object()
        return Response(self.get_serializer(self._project([row])[0]).data, headers=NO_STORE)

    @extend_schema(request=SurveyWriteSerializer, responses={201: SurveySerializer})
    def create(self, request: Request) -> Response:
        payload = SurveyWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        survey = services.create_survey(
            request.membership,  # type: ignore[attr-defined]
            payload.validated_data,
        )
        survey = LarvalSurvey.objects.select_related("void").get(pk=survey.pk)
        return Response(
            self.get_serializer(self._project([survey])[0]).data,
            status=status.HTTP_201_CREATED,
            headers=NO_STORE,
        )

    @extend_schema(request=SurveyVoidSerializer, responses={204: None})
    @action(detail=True, methods=["post"])
    def void(self, request: Request, pk: str | None = None) -> Response:
        target = self.get_object()
        payload = SurveyVoidSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services.void_survey(
            request.membership,  # type: ignore[attr-defined]
            target.pk,
            payload.validated_data["reason"],
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class LarvalModuleViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    """The organization's module gate: one current state, written as appended history."""

    queryset = LarvalSurvey.objects.none()
    serializer_class = LarvalModuleStateSerializer
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {"list": LARVAL_SURVEY_READ, "create": LARVAL_MODULE_ENABLE}

    @extend_schema(responses=LarvalModuleStateSerializer)
    def list(self, request: Request) -> Response:
        state = services.module_state(request.organization)  # type: ignore[attr-defined]
        return Response(LarvalModuleStateSerializer(_module_body(state)).data, headers=NO_STORE)

    @extend_schema(
        request=LarvalModuleWriteSerializer, responses={201: LarvalModuleStateSerializer}
    )
    def create(self, request: Request) -> Response:
        payload = LarvalModuleWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        state = services.set_module(
            request.membership,  # type: ignore[attr-defined]
            payload.validated_data["enabled"],
            payload.validated_data.get("adopted_metrics"),
        )
        return Response(
            LarvalModuleStateSerializer(_module_body(state)).data,
            status=status.HTTP_201_CREATED,
            headers=NO_STORE,
        )


class LarvalProtocolViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    """Named calculation versions with this organization's adoption of each metric."""

    queryset = LarvalSurvey.objects.none()
    serializer_class = LarvalProtocolSerializer
    http_method_names = ["get", "head", "options"]
    pagination_class = None
    required_permissions = {"list": LARVAL_SURVEY_READ}

    @extend_schema(responses=LarvalProtocolSerializer(many=True))
    def list(self, request: Request) -> Response:
        state = services.module_state(request.organization)  # type: ignore[attr-defined]
        metrics = [
            {
                "code": metric.code,
                "numerator": metric.numerator,
                "denominator": metric.denominator,
                "unit": metric.unit,
                "aliases": list(metric.aliases),
                "adopted": metric.code in state.adopted_metrics,
                "banded": metric.code in BANDED_METRICS,
            }
            for metric in METRICS
        ]
        body = [{"code": PROTOCOL_CODE, "species": list(SPECIES), "metrics": metrics}]
        return Response(LarvalProtocolSerializer(body, many=True).data, headers=NO_STORE)
