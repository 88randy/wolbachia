"""PDF negotiation preserves coded JSON errors and current domain authorization."""

from collections.abc import Iterable, Mapping
from typing import Any
from uuid import UUID

from django.http import Http404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import viewsets
from rest_framework.exceptions import NotAcceptable
from rest_framework.negotiation import DefaultContentNegotiation
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle, ScopedRateThrottle

from core.pagination import StandardPagination
from core.views import OrgScopedViewSetMixin
from reporting.applications import ApplyLabel, confirm_label
from reporting.models import LabelApplication, LabelPrintReceipt
from reporting.permissions import LABEL_PERMISSIONS
from reporting.selectors import label_prints
from reporting.serializers import (
    LabelApplicationRequestSerializer,
    LabelApplicationSerializer,
    LabelPrintReceiptSerializer,
    LabelQuerySerializer,
)
from reporting.services import LabelOptions, LabelTarget, request_label_pdf
from uploads.access import actor_from_request


def _label_identity(value: str) -> UUID:
    try:
        return UUID(value)
    except ValueError as error:
        raise Http404 from error


class PDFRenderer(BaseRenderer):
    media_type = "application/pdf"
    format = "pdf"
    charset = None

    def render(
        self,
        data: bytes,
        accepted_media_type: str | None = None,
        renderer_context: Mapping[str, Any] | None = None,
    ) -> bytes:
        return data


class LabelNegotiation(DefaultContentNegotiation):
    def filter_renderers(
        self, renderers: Iterable[BaseRenderer], format: str
    ) -> list[BaseRenderer]:
        selected = [renderer for renderer in renderers if renderer.format == format]
        if not selected:
            raise NotAcceptable
        return selected


class LabelViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[LabelPrintReceipt]):
    queryset = LabelPrintReceipt.objects.none()
    serializer_class = LabelPrintReceiptSerializer
    pagination_class = StandardPagination
    http_method_names = ["get", "options"]
    renderer_classes = [PDFRenderer]
    content_negotiation_class = LabelNegotiation
    throttle_scope = "labels"
    kind = ""

    @property
    def required_permissions(self) -> dict[str, str]:
        permission = LABEL_PERMISSIONS[self.kind]
        return {"labels": permission, "prints": permission}

    def get_throttles(self) -> list[BaseThrottle]:
        return [*super().get_throttles(), ScopedRateThrottle()]

    def finalize_response(
        self, request: Request, response: Response, *args: object, **kwargs: object
    ) -> Response:
        if isinstance(response, Response) and response.exception:
            request.accepted_renderer = JSONRenderer()
            request.accepted_media_type = "application/json"
        result = super().finalize_response(request, response, *args, **kwargs)
        result["Cache-Control"] = "private, no-store"
        result["X-Content-Type-Options"] = "nosniff"
        return result

    @extend_schema(
        parameters=[
            LabelQuerySerializer,
            OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH),
        ],
        responses={(200, "application/pdf"): OpenApiTypes.BINARY},
    )
    def labels(self, request: Request, id: str) -> Response:
        query = LabelQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        artifact = request_label_pdf(
            actor_from_request(request),
            LabelTarget(self.kind, _label_identity(id)),
            LabelOptions(
                quantity=query.validated_data["quantity"],
                paper=query.validated_data["paper"],
                reason=query.validated_data.get("reason", ""),
                reason_text=query.validated_data.get("reason_text", ""),
            ),
        )
        return Response(
            artifact,
            content_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{self.kind}-labels.pdf"'},
        )

    @extend_schema(
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
        responses=LabelPrintReceiptSerializer(many=True),
    )
    def prints(self, request: Request, id: str) -> Response:
        rows = label_prints(actor_from_request(request), self.kind, _label_identity(id))
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)


class LabelApplicationViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[LabelApplication]):
    """Scan confirmation; the resolved record's own read + label permissions are checked."""

    queryset = LabelApplication.objects.none()
    serializer_class = LabelApplicationSerializer
    http_method_names = ["post", "options"]
    throttle_scope = "inventory_scan"
    required_any_permissions = {"create": tuple(LABEL_PERMISSIONS.values())}

    def get_throttles(self) -> list[BaseThrottle]:
        return [*super().get_throttles(), ScopedRateThrottle()]

    @extend_schema(
        request=LabelApplicationRequestSerializer,
        responses={201: LabelApplicationSerializer, 200: LabelApplicationSerializer},
    )
    def create(self, request: Request) -> Response:
        body = LabelApplicationRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        outcome = confirm_label(actor_from_request(request), ApplyLabel(**body.validated_data))
        return Response(
            LabelApplicationSerializer(outcome.application).data,
            status=201 if outcome.is_new else 200,
        )


class LotLabelViewSet(LabelViewSet):
    kind = "lot"


class OvitrapLabelViewSet(LabelViewSet):
    kind = "ovitrap"


class BagLabelViewSet(LabelViewSet):
    kind = "bag"


class ReleaseDeviceLabelViewSet(LabelViewSet):
    kind = "release-device"


class SampleLabelViewSet(LabelViewSet):
    kind = "sample"
