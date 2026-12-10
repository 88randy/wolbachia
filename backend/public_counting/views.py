"""Staff management/review (session) and the anonymous contribution routes (#458)."""

import hashlib
from io import BytesIO
from typing import Any, BinaryIO, cast
from uuid import UUID

from django.db.models import QuerySet
from django.http import Http404, HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from core.pagination import StandardPagination
from core.views import OrgScopedViewSetMixin
from public_counting import services
from public_counting.models import ContributionLicenceVersion, ContributionLink, PublicEggSubmission
from public_counting.permissions import PUBLIC_COUNTING_MANAGE, PUBLIC_COUNTING_REVIEW
from public_counting.selectors import link_projection, submission_projection, submission_rows
from public_counting.serializers import (
    ContributionLicencePublishSerializer,
    ContributionLicenceSerializer,
    ContributionLinkCreatedSerializer,
    ContributionLinkCreateSerializer,
    ContributionLinkRevokeSerializer,
    ContributionLinkSerializer,
    ContributionPageSerializer,
    PublicCountingSettingsSerializer,
    PublicDecisionInputSerializer,
    PublicDecisionVoidInputSerializer,
    PublicSubmissionDetailSerializer,
    PublicSubmissionInputSerializer,
    PublicSubmissionQuerySerializer,
    PublicSubmissionSerializer,
    PublicSubmissionSummarySerializer,
    PublicUploadSerializer,
)
from uploads.access import actor_from_request, current_scope
from uploads.exceptions import UploadStorageError
from uploads.storage import read_object

TOKEN_HEADER = "X-Contribution-Token"  # noqa: S105 -- a header name, not a secret
NO_STORE = {"Cache-Control": "no-store"}


def _uuid(value: object) -> UUID:
    try:
        return UUID(str(value))
    except ValueError:
        raise Http404 from None


class PublicCountingSettingsViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    queryset = ContributionLicenceVersion.objects.none()
    serializer_class = PublicCountingSettingsSerializer
    pagination_class = None
    required_permissions = {
        "retrieve_settings": PUBLIC_COUNTING_MANAGE,
        "replace": PUBLIC_COUNTING_MANAGE,
    }

    @extend_schema(responses=PublicCountingSettingsSerializer)
    def retrieve_settings(self, request: Request) -> Response:
        return Response(
            PublicCountingSettingsSerializer(
                services.settings_projection(request.organization)
            ).data
        )  # type: ignore[attr-defined]

    @extend_schema(
        request=PublicCountingSettingsSerializer, responses=PublicCountingSettingsSerializer
    )
    def replace(self, request: Request) -> Response:
        payload = PublicCountingSettingsSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        actor = actor_from_request(request)
        services.update_settings(actor, **payload.validated_data)
        return Response(
            PublicCountingSettingsSerializer(services.settings_projection(actor.organization)).data
        )


class ContributionLicenceViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    queryset = ContributionLicenceVersion.objects.all()
    serializer_class = ContributionLicenceSerializer
    pagination_class = StandardPagination
    http_method_names = ["get", "post", "options"]
    required_permissions = {"list": PUBLIC_COUNTING_MANAGE, "create": PUBLIC_COUNTING_MANAGE}

    def get_queryset(self) -> QuerySet[ContributionLicenceVersion]:
        return super().get_queryset().order_by("-effective_from", "-created_at", "locale")

    def list(self, request: Request) -> Response:
        page = self.paginate_queryset(self.get_queryset()) or []
        return self.get_paginated_response(ContributionLicenceSerializer(page, many=True).data)

    @extend_schema(request=ContributionLicencePublishSerializer, responses={201: None})
    def create(self, request: Request) -> Response:
        payload = ContributionLicencePublishSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services.publish_licence(actor_from_request(request), **payload.validated_data)
        return Response(status=201)


class ContributionLinkViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    queryset = ContributionLink.objects.all()
    serializer_class = ContributionLinkSerializer
    pagination_class = StandardPagination
    http_method_names = ["get", "post", "options"]
    required_permissions = {
        action: PUBLIC_COUNTING_MANAGE for action in ("list", "create", "revoke")
    }

    def get_queryset(self) -> QuerySet[ContributionLink]:
        return services.link_rows(self.request.organization)  # type: ignore[attr-defined]

    def list(self, request: Request) -> Response:
        page = self.paginate_queryset(self.get_queryset()) or []
        return self.get_paginated_response(
            ContributionLinkSerializer([link_projection(link) for link in page], many=True).data
        )

    @extend_schema(
        request=ContributionLinkCreateSerializer, responses={201: ContributionLinkCreatedSerializer}
    )
    def create(self, request: Request) -> Response:
        payload = ContributionLinkCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        values = payload.validated_data
        link, token = services.create_link(actor_from_request(request), values)

        body = {**link_projection(link), "submission_count": 0, "token": token}
        return Response(ContributionLinkCreatedSerializer(body).data, status=201, headers=NO_STORE)

    @extend_schema(request=ContributionLinkRevokeSerializer, responses={204: None})
    @action(detail=True, methods=["post"])
    def revoke(self, request: Request, pk: str | None = None) -> Response:
        payload = ContributionLinkRevokeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services.revoke_link(actor_from_request(request), _uuid(pk), payload.validated_data)
        return Response(status=204)


class PublicSubmissionViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    queryset = PublicEggSubmission.objects.all()
    serializer_class = PublicSubmissionSummarySerializer
    pagination_class = StandardPagination
    http_method_names = ["get", "post", "options"]
    required_permissions = {
        action: PUBLIC_COUNTING_REVIEW
        for action in ("list", "retrieve", "decision", "void_decision", "image")
    }

    def get_queryset(self) -> QuerySet[PublicEggSubmission]:
        return submission_rows(self.request.organization)  # type: ignore[attr-defined]

    def _row(self) -> PublicEggSubmission:
        row = self.get_queryset().filter(public_id=_uuid(self.kwargs["pk"])).first()
        if row is None:
            raise Http404
        return cast(PublicEggSubmission, row)

    @extend_schema(parameters=[PublicSubmissionQuerySerializer])
    def list(self, request: Request) -> Response:
        query = PublicSubmissionQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        rows = self.get_queryset()
        if status := query.validated_data.get("status"):
            rows = rows.filter(status=status)
        if link := query.validated_data.get("link"):
            rows = rows.filter(link__code=link)
        page = self.paginate_queryset(rows) or []
        return self.get_paginated_response(
            PublicSubmissionSummarySerializer(
                [submission_projection(row) for row in page], many=True
            ).data
        )

    @extend_schema(responses=PublicSubmissionDetailSerializer)
    def retrieve(self, request: Request, pk: str | None = None) -> Response:
        return Response(
            PublicSubmissionDetailSerializer(submission_projection(self._row(), detail=True)).data
        )

    @extend_schema(
        request=PublicDecisionInputSerializer, responses=PublicSubmissionDetailSerializer
    )
    @action(detail=True, methods=["post"])
    def decision(self, request: Request, pk: str | None = None) -> Response:
        payload = PublicDecisionInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services.decide(actor_from_request(request), _uuid(pk), payload.validated_data)
        return self.retrieve(request, pk)

    @extend_schema(
        request=PublicDecisionVoidInputSerializer, responses=PublicSubmissionDetailSerializer
    )
    @action(detail=True, methods=["post"], url_path="decision/void")
    def void_decision(self, request: Request, pk: str | None = None) -> Response:
        payload = PublicDecisionVoidInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services.void_decision(actor_from_request(request), _uuid(pk), payload.validated_data)
        return self.retrieve(request, pk)

    @extend_schema(
        responses={
            (200, "image/jpeg"): OpenApiTypes.BINARY,
            (200, "image/png"): OpenApiTypes.BINARY,
            (200, "image/webp"): OpenApiTypes.BINARY,
        }
    )
    @action(detail=True, methods=["get"])
    def image(self, request: Request, pk: str | None = None) -> HttpResponse:
        actor = actor_from_request(request)
        verified = self._row().upload.verification
        content = read_object(verified.object_key)
        if (
            len(content) != verified.size_bytes
            or hashlib.sha256(content).hexdigest() != verified.sha256
        ):
            raise UploadStorageError
        # Unlocked I/O certifies nothing: a permission lost meanwhile is checked again.
        if not current_scope(actor).allows(PUBLIC_COUNTING_REVIEW):
            raise PermissionDenied
        response = HttpResponse(content, content_type=verified.content_type)
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Disposition"] = "inline"
        return response


# --- Public ---------------------------------------------------------------------------------

TOKEN_PARAMETER = OpenApiParameter(
    TOKEN_HEADER, OpenApiTypes.STR, OpenApiParameter.HEADER, required=True
)


class ContributeView(APIView):
    """No session, no cookies; the link token travels only in a header (#458)."""

    authentication_classes: list[Any] = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "contribute_write"

    def token(self, request: Request) -> str:
        return request.headers.get(TOKEN_HEADER, "")


class ContributePageView(ContributeView):
    throttle_scope = "contribute_read"

    @extend_schema(
        auth=[],
        parameters=[TOKEN_PARAMETER, OpenApiParameter("locale", OpenApiTypes.STR)],
        responses=ContributionPageSerializer,
    )
    def get(self, request: Request, org_slug: str) -> Response:
        locale = request.query_params.get("locale", services.DEFAULT_LOCALE)
        body = services.public_page(org_slug, self.token(request), locale)
        return Response(ContributionPageSerializer(body).data, headers=NO_STORE)


class ContributeUploadView(ContributeView):
    @extend_schema(
        auth=[],
        parameters=[TOKEN_PARAMETER],
        request={
            "image/jpeg": OpenApiTypes.BINARY,
            "image/png": OpenApiTypes.BINARY,
            "image/webp": OpenApiTypes.BINARY,
        },
        responses={201: PublicUploadSerializer},
    )
    def post(self, request: Request, org_slug: str) -> Response:
        body = services.accept_public_upload(
            org_slug,
            self.token(request),
            (
                request.content_type.split(";")[0].strip(),
                cast(BinaryIO, request.stream or BytesIO()),
            ),
        )
        return Response(PublicUploadSerializer(body).data, status=201, headers=NO_STORE)


class ContributeSubmissionView(ContributeView):
    @extend_schema(
        auth=[],
        parameters=[TOKEN_PARAMETER],
        request=PublicSubmissionInputSerializer,
        responses={201: PublicSubmissionSerializer, 200: PublicSubmissionSerializer},
    )
    def post(self, request: Request, org_slug: str) -> Response:
        token = self.token(request)
        # A bad link answers 404 before the body is even parsed.
        services.resolve_link(org_slug, token)
        payload = PublicSubmissionInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        body, created = services.submit(org_slug, token, payload.validated_data)
        return Response(
            PublicSubmissionSerializer(body).data, status=201 if created else 200, headers=NO_STORE
        )
