"""Regulatory endpoints (W57-W59) and the public portal (W69-W71). Thin: services do the work."""

import io
from typing import Any, cast

from django.conf import settings
from django.db.models import Q
from django.http import FileResponse, Http404, HttpResponse
from django.urls import reverse
from django.utils.dateparse import parse_datetime
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle, ScopedRateThrottle, UserRateThrottle
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import USER_LOOKUP
from core.authentication import ApiSessionAuthentication
from core.exceptions import FieldValidationError
from core.pagination import StreamCursorPagination
from core.time import localdate, server_now
from core.views import OrgScopedViewSetMixin
from organizations.exceptions import NoActiveMembershipError
from organizations.models import Membership, Organization
from organizations.selectors import resolve_active_membership
from organizations.services import effective_scope
from privacy import arco, portal, portal_downloads
from privacy.api_keys import ApiKeyInput, issue_api_key, revoke_api_key
from privacy.export_jobs import (
    create_export_job,
    job_rows,
    open_export_artifact,
    revise_export,
    revision_history,
)
from privacy.export_preview import preview_pdf, preview_table
from privacy.exports import (
    SYNC_MAX_ROWS,
    ExportRequest,
    ExportTooLargeError,
    build_export,
    to_csv,
    to_xlsx,
)
from privacy.models import (
    ApiKey,
    ArcoRequest,
    DataTransferAuthorization,
    ExportJob,
    ExportLog,
    PortalConfigurationVersion,
)
from privacy.names import person_name, with_actor_name
from privacy.permissions import (
    API_KEY_MANAGE,
    API_KEY_READ,
    ARCO_MANAGE,
    ARCO_READ,
    EXPORT_RUN,
    PORTAL_MANAGE,
    PORTAL_READ,
    TRANSFER_AUTHORIZATION_MANAGE,
    TRANSFER_AUTHORIZATION_READ,
)
from privacy.portal_config import (
    DOWNLOAD_FORMATS,
    DOWNLOADABLE_REPORTS,
    PortalPolicy,
    current_policy,
    default_policy,
    published_policy,
    save_configuration,
)
from privacy.retention import retention_overview
from privacy.serializers import (
    ApiKeyCreatedSerializer,
    ApiKeyCreateSerializer,
    ApiKeyRevokeSerializer,
    ApiKeySerializer,
    ArcoCreateSerializer,
    ArcoEventSerializer,
    ArcoExtendSerializer,
    ArcoRequestSerializer,
    ArcoResolveSerializer,
    ArcoTransitionSerializer,
    ArcoUpdateSerializer,
    ExportAcceptedSerializer,
    ExportJobSerializer,
    ExportLogSerializer,
    ExportPreviewSerializer,
    ExportQuerySerializer,
    ExportRevisionSerializer,
    ExportRevisionWriteSerializer,
    PortalConfigurationSerializer,
    PortalConfigurationWriteSerializer,
    PortalCoverageSerializer,
    PortalDownloadsSerializer,
    PortalHomeSerializer,
    PortalReleasesSerializer,
    RetentionSerializer,
    TransferAuthorizationCreateSerializer,
    TransferAuthorizationSerializer,
    TransferRevocationSerializer,
)
from privacy.services import (
    TransferAuthorizationInput,
    create_transfer_authorization,
    revoke_transfer_authorization,
)
from uploads.access import actor_from_request


@method_decorator(never_cache, name="dispatch")
class TransferAuthorizationViewSet(
    OrgScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """W59: authorizations for personal data leaving the platform; revoke, never edit."""

    queryset = (
        DataTransferAuthorization.objects.select_related("revocation", "center", "quadrant")
        .annotate(created_by_name=person_name("created_by_id"))
        .order_by("-created_at", "-id")
    )
    serializer_class = TransferAuthorizationSerializer
    pagination_class = StreamCursorPagination
    http_method_names = ["get", "head", "post", "options"]
    required_permissions = {
        "list": TRANSFER_AUTHORIZATION_READ,
        "retrieve": TRANSFER_AUTHORIZATION_READ,
        "create": TRANSFER_AUTHORIZATION_MANAGE,
        "revoke": TRANSFER_AUTHORIZATION_MANAGE,
    }

    def get_queryset(self) -> Any:  # noqa: ANN401
        rows = super().get_queryset()
        params = self.request.query_params
        search = (params.get("search") or "").strip()
        if search:
            rows = rows.filter(
                Q(recipient_institution__icontains=search) | Q(reference__icontains=search)
            )
        now = server_now()
        wanted = params.get("status")
        if wanted == "revoked":
            rows = rows.filter(revocation__isnull=False)
        elif wanted == "expired":
            rows = rows.filter(revocation__isnull=True, valid_until__lte=now)
        elif wanted == "scheduled":
            rows = rows.filter(revocation__isnull=True, valid_from__gt=now, valid_until__gt=now)
        elif wanted == "active":
            rows = rows.filter(revocation__isnull=True, valid_from__lte=now, valid_until__gt=now)
        return rows

    @extend_schema(
        parameters=[
            OpenApiParameter("search", str, description="Institution or reference contains."),
            OpenApiParameter(
                "status", str, enum=["active", "scheduled", "expired", "revoked"], required=False
            ),
        ]
    )
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().list(request, *args, **kwargs)

    @extend_schema(
        request=TransferAuthorizationCreateSerializer,
        responses={201: TransferAuthorizationSerializer},
    )
    def create(self, request: Request, *args: object, **kwargs: object) -> Response:
        payload = TransferAuthorizationCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        created = create_transfer_authorization(
            actor_from_request(request),
            TransferAuthorizationInput(
                recipient_institution=data["recipient_institution"],
                center_id=data["center_id"],
                quadrant_id=data["quadrant_id"],
                valid_from=data["valid_from"],
                valid_until=data["valid_until"],
                reference=data["reference"],
                fields=tuple(data["fields"]) if "fields" in data else None,
            ),
        )
        created = self.get_queryset().get(pk=created.pk)
        return Response(TransferAuthorizationSerializer(created).data, status=201)

    @extend_schema(request=TransferRevocationSerializer, responses=TransferAuthorizationSerializer)
    @action(detail=True, methods=["post"])
    def revoke(self, request: Request, pk: str | None = None) -> Response:
        payload = TransferRevocationSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        authorization = self.get_object()
        revoke_transfer_authorization(
            actor_from_request(request), authorization.pk, payload.validated_data["reason"]
        )
        return Response(TransferAuthorizationSerializer(self.get_queryset().get(pk=pk)).data)


class ExportViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    """W57: official export; personal columns come out empty without an authorization."""

    queryset = DataTransferAuthorization.objects.none()
    serializer_class = ExportQuerySerializer
    required_permissions = {"list": EXPORT_RUN}
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "export"
    pagination_class = None

    @extend_schema(
        parameters=[ExportQuerySerializer],
        responses={
            200: OpenApiResponse(description="CSV or XLSX file (at most 10,000 rows)."),
            202: ExportAcceptedSerializer,
        },
    )
    def list(self, request: Request, *args: object, **kwargs: object) -> HttpResponse | Response:
        query = ExportQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        data = query.validated_data
        actor = actor_from_request(request)
        export = ExportRequest(
            data["dataset"],
            data["date_from"],
            data["date_to"],
            data.get("recipient_institution", ""),
            include_voided=data["include_voided"],
            purpose=data["purpose"],
            max_rows=SYNC_MAX_ROWS,
        )
        try:
            header, table = build_export(actor, export)
        except ExportTooLargeError:
            job = create_export_job(actor, export, data["file_format"])
            url = reverse("export-job-detail", kwargs={"pk": job.pk})
            return Response({"job_id": job.pk, "status_url": url}, status=status.HTTP_202_ACCEPTED)
        name = f"{data['dataset']}_{data['date_from']}_{data['date_to']}"
        if data["file_format"] == "xlsx":
            content = to_xlsx(header, table)
            content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        else:
            content = to_csv(header, table)
            content_type = "text/csv; charset=utf-8"
        response = HttpResponse(content, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{name}.{data["file_format"]}"'
        response["Cache-Control"] = "no-store"
        return response


@method_decorator(never_cache, name="dispatch")
class ExportJobViewSet(
    OrgScopedViewSetMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet[ExportJob]
):
    """Progress and private download of a large W57 export; only its requester, always re-checked."""

    queryset = ExportJob.objects.none()
    serializer_class = ExportJobSerializer
    pagination_class = None
    required_permissions = {
        "retrieve": EXPORT_RUN,
        "download": EXPORT_RUN,
        "preview": EXPORT_RUN,
        "preview_pdf": EXPORT_RUN,
        "revisions": EXPORT_RUN,
        "revise": EXPORT_RUN,
    }

    def get_throttles(self) -> list[BaseThrottle]:
        if self.action in ("download", "preview", "preview_pdf"):
            self.throttle_scope = "export_download"
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get_queryset(self) -> Any:  # noqa: ANN401
        if getattr(self, "swagger_fake_view", False):
            return ExportJob.objects.none()
        return job_rows(actor_from_request(self.request))

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"])
    def download(self, request: Request, pk: str | None = None) -> FileResponse:
        job, stream = open_export_artifact(actor_from_request(request), self.get_object().pk)
        name = f"{job.dataset}_{job.date_from}_{job.date_to}.{job.file_format}"
        content_type = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            if job.file_format == "xlsx"
            else "text/csv; charset=utf-8"
        )
        response = FileResponse(
            stream, content_type=content_type, as_attachment=True, filename=name
        )
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response

    @extend_schema(responses=ExportPreviewSerializer)
    @action(detail=True, methods=["get"])
    def preview(self, request: Request, pk: str | None = None) -> Response:
        job, columns, rows, truncated = self._preview(request)
        body = {
            "job_id": job.pk,
            "columns": columns,
            "rows": rows,
            "row_count": job.row_count,
            "truncated": truncated,
        }
        return Response(ExportPreviewSerializer(body).data)

    @extend_schema(responses={(200, "application/pdf"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"], url_path="preview-pdf")
    def preview_pdf(self, request: Request, pk: str | None = None) -> HttpResponse:
        _job, columns, rows, _truncated = self._preview(request)
        response = HttpResponse(preview_pdf(columns, rows), content_type="application/pdf")
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response

    def _preview(self, request: Request) -> tuple[ExportJob, list[str], list[list[str]], bool]:
        job, stream = open_export_artifact(actor_from_request(request), self.get_object().pk)
        with stream:
            columns, rows, truncated = preview_table(io.BytesIO(stream.read()), job.file_format)
        return job, columns, rows, truncated

    @extend_schema(responses=ExportRevisionSerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    def revisions(self, request: Request, pk: str | None = None) -> Response:
        """GET: original and revised exports, oldest first. POST `{reason}`: revise (202)."""
        actor = actor_from_request(request)
        identifier = self.get_object().pk
        if request.method == "POST":
            payload = ExportRevisionWriteSerializer(data=request.data)
            payload.is_valid(raise_exception=True)
            job = revise_export(actor, identifier, payload.validated_data["reason"])
            url = reverse("export-job-detail", kwargs={"pk": job.pk})
            return Response({"job_id": job.pk, "status_url": url}, status=status.HTTP_202_ACCEPTED)
        entries = [
            {
                "revision": number,
                "reason": reason or None,
                "job": job,
                "sha256": job.sha256,
                "size_bytes": job.size_bytes,
            }
            for number, reason, job in revision_history(actor, identifier)
        ]
        return Response(ExportRevisionSerializer(entries, many=True).data)


@method_decorator(never_cache, name="dispatch")
class ArcoRequestViewSet(
    OrgScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """W58: register, track and resolve ARCO requests."""

    queryset = ArcoRequest.objects.all()
    serializer_class = ArcoRequestSerializer
    pagination_class = StreamCursorPagination
    http_method_names = ["get", "head", "post", "patch", "options"]
    required_permissions = {
        "list": ARCO_READ,
        "retrieve": ARCO_READ,
        "create": ARCO_MANAGE,
        "partial_update": ARCO_MANAGE,
        "resolve": ARCO_MANAGE,
        "transition": ARCO_MANAGE,
        "extend": ARCO_MANAGE,
        "events": ARCO_READ,
    }

    def get_queryset(self) -> Any:  # noqa: ANN401
        rows = (
            super()
            .get_queryset()
            .annotate(owner_name=person_name("owner_id"))
            .prefetch_related("events")
            .order_by("-received_on", "-id")
        )
        params = self.request.query_params
        if params.get("status") in ArcoRequest.Status.values:
            rows = rows.filter(status=params["status"])
        if params.get("request_type") in ArcoRequest.Kind.values:
            rows = rows.filter(request_type=params["request_type"])
        search = (params.get("search") or "").strip()
        if search:
            rows = rows.filter(requester_reference__icontains=search)
        return rows

    @extend_schema(
        parameters=[
            OpenApiParameter("search", str, description="Requester reference contains."),
            OpenApiParameter("status", str, enum=list(ArcoRequest.Status.values), required=False),
            OpenApiParameter(
                "request_type", str, enum=list(ArcoRequest.Kind.values), required=False
            ),
        ]
    )
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().list(request, *args, **kwargs)

    def _owner(self, owner_id: Any) -> User | None:  # noqa: ANN401
        if owner_id is None:
            return None
        membership = (
            Membership.objects.filter(
                organization=self.request.organization,  # type: ignore[attr-defined]
                user_id=owner_id,
                is_active=True,
                user__is_active=True,
            )
            .select_related("user", "organization")
            .first()
        )
        # The owner works the request: they must hold ARCO management themselves.
        if membership is None or not effective_scope(membership).allows(ARCO_MANAGE):
            raise FieldValidationError("owner_id", "invalid")
        return membership.user

    @extend_schema(request=ArcoCreateSerializer, responses={201: ArcoRequestSerializer})
    def create(self, request: Request, *args: object, **kwargs: object) -> Response:
        payload = ArcoCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        received = data.get("received_on") or localdate(request.organization)  # type: ignore[attr-defined]
        due_on = arco.due_for_received(request.organization, received)  # type: ignore[attr-defined]
        created = ArcoRequest.objects.create(
            organization=request.organization,  # type: ignore[attr-defined]
            created_by=cast(User, request.user),
            request_type=data["request_type"],
            requester_reference=data["requester_reference"].strip(),
            received_on=received,
            due_on=due_on,
            owner=self._owner(data["owner_id"]),
        )
        return Response(ArcoRequestSerializer(created).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=ArcoUpdateSerializer, responses=ArcoRequestSerializer)
    def partial_update(self, request: Request, *args: object, **kwargs: object) -> Response:
        if "status" in request.data:  # A status change needs a reason: `/transition/` only.
            raise FieldValidationError("status", "use_transition")
        payload = ArcoUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        item = self.get_object()
        data = payload.validated_data
        if "owner_id" in data:
            item = arco.assign_owner(item, self._owner(data["owner_id"]))
        return Response(ArcoRequestSerializer(item, context=self.get_serializer_context()).data)

    @extend_schema(request=ArcoResolveSerializer, responses=ArcoRequestSerializer)
    @action(detail=True, methods=["post"])
    def resolve(self, request: Request, pk: str | None = None) -> Response:
        payload = ArcoResolveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        item = arco.transition(
            self.get_object(),
            cast(User, request.user),
            arco.Transition(
                payload.validated_data["outcome"],
                payload.validated_data["resolution_note"].strip(),
            ),
        )
        return Response(ArcoRequestSerializer(item, context=self.get_serializer_context()).data)

    @extend_schema(request=ArcoTransitionSerializer, responses=ArcoRequestSerializer)
    @action(detail=True, methods=["post"])
    def transition(self, request: Request, pk: str | None = None) -> Response:
        """Forward-only status change with a reason; 409 + `blocked_by` when it cannot apply."""
        payload = ArcoTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        item = arco.transition(
            self.get_object(),
            cast(User, request.user),
            arco.Transition(
                payload.validated_data["status"], payload.validated_data["reason"].strip()
            ),
        )
        return Response(ArcoRequestSerializer(item, context=self.get_serializer_context()).data)

    @extend_schema(request=ArcoExtendSerializer, responses=ArcoRequestSerializer)
    @action(detail=True, methods=["post"])
    def extend(self, request: Request, pk: str | None = None) -> Response:
        """The single justified extension of one clock (equal period, never automatic)."""
        payload = ArcoExtendSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        item = arco.extend(
            self.get_object(),
            cast(User, request.user),
            arco.Extension(
                payload.validated_data["stage"], payload.validated_data["justification"].strip()
            ),
        )
        return Response(ArcoRequestSerializer(item, context=self.get_serializer_context()).data)

    @extend_schema(responses=ArcoEventSerializer(many=True))
    @action(detail=True, methods=["get"], pagination_class=None)
    def events(self, request: Request, pk: str | None = None) -> Response:
        """The insert-only history: transitions and extensions, oldest first."""
        events = self.get_object().events.all()
        if effective_scope(request.membership).allows(USER_LOOKUP):  # type: ignore[attr-defined]
            events = events.annotate(created_by_name=person_name("created_by_id"))
        return Response(ArcoEventSerializer(events, many=True).data)


class ExportLogViewSet(OrgScopedViewSetMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """W60, second tab: receipts of the official exports (filters only, never row values)."""

    queryset = ExportLog.objects.all()
    serializer_class = ExportLogSerializer
    pagination_class = StreamCursorPagination
    http_method_names = ["get", "head", "options"]
    required_permissions = {"list": "access_log.read"}

    @extend_schema(
        parameters=[
            OpenApiParameter("created_after", OpenApiTypes.DATETIME, required=False),
            OpenApiParameter("created_before", OpenApiTypes.DATETIME, required=False),
        ]
    )
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().list(request, *args, **kwargs)

    def get_queryset(self) -> Any:  # noqa: ANN401
        rows = with_actor_name(super().get_queryset()).order_by("-created_at", "-id")
        for key, lookup in (
            ("created_after", "created_at__gte"),
            ("created_before", "created_at__lt"),
        ):
            value = parse_datetime(self.request.query_params.get(key) or "")
            if value is not None:
                rows = rows.filter(**{lookup: value})
        return rows


class PortalSettingsViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    """REG-06: the versioned public-portal configuration (#459). A save is a new revision."""

    queryset = PortalConfigurationVersion.objects.all()
    serializer_class = PortalConfigurationSerializer
    pagination_class = StreamCursorPagination
    http_method_names = ["get", "head", "put", "options"]
    required_permissions = {
        "list": PORTAL_MANAGE,
        "replace": PORTAL_MANAGE,
        "history": PORTAL_MANAGE,
    }

    def get_queryset(self) -> Any:  # noqa: ANN401
        return super().get_queryset().annotate(author_name=person_name("created_by_id"))

    def _current(self) -> dict[str, Any]:
        row = self.get_queryset().order_by("-revision").first()
        if row is not None:
            return PortalConfigurationSerializer(row).data
        policy = default_policy()
        return {
            **{name: None for name in PortalConfigurationSerializer().fields},
            "revision": 0,
            "enabled": False,
            "indicators": [],
            "suppression_mode": policy.suppression_mode,
            "min_cell": policy.min_cell,
            "exclude_open_blind_counts": policy.exclude_open_blind_counts,
            "totals_period": policy.totals.kind,
            "coverage_period": policy.coverage.kind,
            "downloads": [],
            "show_everything_ack": False,
        }

    @extend_schema(responses=PortalConfigurationSerializer)
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        return Response(self._current(), headers={"Cache-Control": "private, no-store"})

    @extend_schema(responses=PortalConfigurationSerializer(many=True))
    @action(detail=False, methods=["get"])
    def history(self, request: Request) -> Response:
        page = self.paginate_queryset(self.get_queryset())
        return self.get_paginated_response(PortalConfigurationSerializer(page, many=True).data)

    @extend_schema(
        request=PortalConfigurationWriteSerializer, responses=PortalConfigurationSerializer
    )
    @action(detail=False, methods=["put"], url_path="update")
    def replace(self, request: Request) -> Response:
        payload = PortalConfigurationWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        save_configuration(
            request.organization,  # type: ignore[attr-defined]
            cast(User, request.user),
            dict(payload.validated_data),
        )
        return Response(self._current())


class SignedInDownloadThrottle(UserRateThrottle):
    """The `export_download` budget, on top of the portal one, for signed-in W71 downloads."""

    scope = "export_download"

    def allow_request(self, request: Request, view: APIView) -> bool:
        return not request.user.is_authenticated or super().allow_request(request, view)


def holds_permission(request: Request, organization: Organization, code: str) -> bool:
    """Whether the session user holds `code` in `organization` (a public route has no header)."""
    if not request.user.is_authenticated:
        return False
    try:
        membership = resolve_active_membership(cast(User, request.user), organization.slug)
    except NoActiveMembershipError:
        return False
    return effective_scope(membership).allows(code)


PREVIEW_PARAMETER = OpenApiParameter(
    "preview",
    str,
    enum=["1"],
    required=False,
    description="`1`: the saved configuration even while the portal is off (portal.manage only).",
)


class PortalView(APIView):
    """Public, read-only, aggregates only. 404 when the organization has the portal off.

    A session is read only to recognize `portal.read` (W71) and `portal.manage` (`?preview=1`);
    it never widens a figure beyond the organization's configuration.
    """

    authentication_classes = [ApiSessionAuthentication]
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "portal"

    def _context(self, request: Request, org_slug: str) -> tuple[Organization, PortalPolicy]:
        organization = Organization.objects.filter(slug=org_slug, is_active=True).first()
        if organization is None:
            raise Http404
        if request.query_params.get("preview") == "1" and holds_permission(
            request, organization, PORTAL_MANAGE
        ):
            return organization, current_policy(organization)
        policy = published_policy(organization)
        if policy is None:
            raise Http404
        return organization, policy

    def _respond(self, payload: dict[str, Any]) -> Response:
        # A source void or portal withdrawal must be observed on the next server read.
        return Response(payload, headers={"Cache-Control": "no-store"})


class PortalHomeView(PortalView):
    @extend_schema(parameters=[PREVIEW_PARAMETER], responses={200: PortalHomeSerializer})
    def get(self, request: Request, org_slug: str) -> Response:
        organization, policy = self._context(request, org_slug)
        enabled = list(policy.indicators)
        summary = [code for code in enabled if code in portal.SUMMARY_INDICATORS]
        return self._respond(
            {
                "organization": {
                    "name": organization.name,
                    "slug": organization.slug,
                    "logo_url": (
                        f"/api/v1/portal/{organization.slug}/logo/"
                        if organization.logo_content
                        else None
                    ),
                },
                "enabled_indicators": enabled,
                "suppression_policy_version": policy.version(),
                "indicators": portal.indicators(organization, policy, summary),
            }
        )


class PortalReleasesByWeekView(PortalView):
    @extend_schema(parameters=[PREVIEW_PARAMETER], responses={200: PortalReleasesSerializer})
    def get(self, request: Request, org_slug: str) -> Response:
        organization, policy = self._context(request, org_slug)
        if "releases_by_week" not in policy.indicators:
            raise Http404
        return self._respond(portal.releases_by_week(organization, policy))


class PortalCoverageView(PortalView):
    @extend_schema(parameters=[PREVIEW_PARAMETER], responses={200: PortalCoverageSerializer})
    def get(self, request: Request, org_slug: str) -> Response:
        organization, policy = self._context(request, org_slug)
        if "coverage" not in policy.indicators:
            raise Http404
        return self._respond(portal.coverage(organization, policy))


class PortalLogoView(PortalView):
    """The public face of the organization: its own logo, only when the portal is on."""

    @extend_schema(responses={(200, "image/png"): OpenApiTypes.BINARY})
    def get(self, request: Request, org_slug: str) -> HttpResponse:
        organization, _policy = self._context(request, org_slug)
        if not organization.logo_content:
            raise Http404
        response = HttpResponse(bytes(organization.logo_content), content_type="image/png")
        response["Cache-Control"] = "public, max-age=300"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class PortalDownloadsView(PortalView):
    """W71: the configured reports this caller may download, with period and cut-off."""

    @extend_schema(responses={200: PortalDownloadsSerializer})
    def get(self, request: Request, org_slug: str) -> Response:
        organization = Organization.objects.filter(slug=org_slug, is_active=True).first()
        policy = published_policy(organization) if organization else None
        if organization is None or policy is None:
            raise Http404
        signed_in = holds_permission(request, organization, PORTAL_READ)
        reports = []
        for entry in policy.downloads:
            if entry["report"] not in policy.indicators:
                continue
            if entry["audience"] == "signed_in" and not signed_in:
                continue
            payload = portal_downloads.report_payload(organization, policy, entry["report"])
            reports.append({**entry, "period": payload["period"], "cutoff": payload["cutoff"]})
        return self._respond(
            {
                "suppression_policy_version": policy.version(),
                "signed_in": signed_in,
                "api_docs_url": (settings.PORTAL_API_DOCS_URL or None) if signed_in else None,
                "reports": reports,
            }
        )


class PortalDownloadFileView(PortalView):
    """One W71 file: same mask, period and policy as the screen; 404 when not configured."""

    def get_throttles(self) -> list[BaseThrottle]:
        return [*super().get_throttles(), SignedInDownloadThrottle()]

    @extend_schema(
        operation_id="portal_download_file",
        parameters=[
            OpenApiParameter(
                "file_name",
                str,
                "path",
                enum=[f"{r}.{f}" for r in DOWNLOADABLE_REPORTS for f in DOWNLOAD_FORMATS],
            ),
        ],
        responses={(200, "application/octet-stream"): OpenApiTypes.BINARY},
    )
    def get(self, request: Request, org_slug: str, file_name: str) -> HttpResponse:
        organization = Organization.objects.filter(slug=org_slug, is_active=True).first()
        policy = published_policy(organization) if organization else None
        if organization is None or policy is None:
            raise Http404
        signed_in = holds_permission(request, organization, PORTAL_READ)
        report, _dot, file_format = file_name.partition(".")
        if not policy.download(report, file_format, signed_in=signed_in):
            raise Http404
        rendered = portal_downloads.render_report(organization, policy, file_name)
        if signed_in:
            portal_downloads.record_portal_download(cast(User, request.user), policy, rendered)
        name = f"{organization.slug}_{report}_{localdate(organization).isoformat()}.{file_format}"
        response = HttpResponse(
            rendered.content, content_type=portal_downloads.CONTENT_TYPES[file_format]
        )
        response["Content-Disposition"] = f'attachment; filename="{name}"'
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


@method_decorator(never_cache, name="dispatch")
class ApiKeyViewSet(
    OrgScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """W66: one key per institution. The secret is in the creation answer only; revoke, never edit."""

    queryset = (
        ApiKey.objects.select_related("center", "quadrant")
        .annotate(
            created_by_name=person_name("created_by_id"),
            revoked_by_name=person_name("revoked_by_id"),
        )
        .order_by("-created_at", "-id")
    )
    serializer_class = ApiKeySerializer
    pagination_class = StreamCursorPagination
    http_method_names = ["get", "head", "post", "options"]
    required_permissions = {
        "list": API_KEY_READ,
        "retrieve": API_KEY_READ,
        "create": API_KEY_MANAGE,
        "revoke": API_KEY_MANAGE,
    }

    def get_queryset(self) -> Any:  # noqa: ANN401
        rows = super().get_queryset()
        params = self.request.query_params
        search = (params.get("search") or "").strip()
        if search:
            rows = rows.filter(institution__icontains=search)
        now = server_now()
        wanted = params.get("status")
        if wanted == "revoked":
            rows = rows.filter(revoked_at__isnull=False)
        elif wanted == "expired":
            rows = rows.filter(revoked_at__isnull=True, valid_until__lte=now)
        elif wanted == "scheduled":
            rows = rows.filter(revoked_at__isnull=True, valid_from__gt=now, valid_until__gt=now)
        elif wanted == "active":
            rows = rows.filter(revoked_at__isnull=True, valid_from__lte=now, valid_until__gt=now)
        return rows

    @extend_schema(
        parameters=[
            OpenApiParameter("search", str, description="Institution contains."),
            OpenApiParameter(
                "status", str, enum=["active", "scheduled", "expired", "revoked"], required=False
            ),
        ]
    )
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().list(request, *args, **kwargs)

    @extend_schema(request=ApiKeyCreateSerializer, responses={201: ApiKeyCreatedSerializer})
    def create(self, request: Request, *args: object, **kwargs: object) -> Response:
        payload = ApiKeyCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        created, token = issue_api_key(
            request.organization,  # type: ignore[attr-defined]
            request.user,  # type: ignore[arg-type]
            ApiKeyInput(
                institution=data["institution"],
                center_id=data["center_id"],
                quadrant_id=data["quadrant_id"],
                endpoints=tuple(data["endpoints"]),
                rate_limit_per_day=data["rate_limit_per_day"],
                valid_from=data["valid_from"],
                valid_until=data["valid_until"],
            ),
        )
        row = self.get_queryset().get(pk=created.pk)
        row.secret = token  # type: ignore[attr-defined]
        return Response(
            ApiKeyCreatedSerializer(row).data,
            status=201,
            headers={"Cache-Control": "no-store"},
        )

    @extend_schema(request=ApiKeyRevokeSerializer, responses=ApiKeySerializer)
    @action(detail=True, methods=["post"])
    def revoke(self, request: Request, pk: str | None = None) -> Response:
        payload = ApiKeyRevokeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        key = self.get_object()
        revoke_api_key(
            key,
            request.user,  # type: ignore[arg-type]
            payload.validated_data["reason"],
        )
        return Response(ApiKeySerializer(self.get_queryset().get(pk=pk)).data)


class RetentionViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet):
    """W61: the retention jobs that exist today, read-only."""

    queryset = ApiKey.objects.none()
    pagination_class = None
    http_method_names = ["get", "head", "options"]
    required_permissions = {"overview": "access_log.read"}

    @extend_schema(responses=RetentionSerializer)
    def overview(self, request: Request) -> Response:
        return Response(
            RetentionSerializer(retention_overview()).data,
            headers={"Cache-Control": "private, no-store"},
        )
