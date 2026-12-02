from typing import Any
from uuid import UUID

from django.db.models import Prefetch, QuerySet
from django.http import Http404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response

from analytics.operations_sources import (
    OperationsFleetPagination,
    OperationsShiftSourceSerializer,
    OperationsSourceQuerySerializer,
    selected_fleet_shifts,
)
from core.pagination import StandardPagination
from core.views import OrgScopedViewSetMixin
from reviews.serializers import ShiftDecisionRequestSerializer, ShiftDecisionSerializer
from shifts.models import Shift, ShiftMotorcycleUse, ShiftStatus
from shifts.permissions import SHIFT_READ, SHIFT_VALIDATE
from shifts.selectors import list_shifts
from shifts.serializers import (
    ShiftDetailSerializer,
    ShiftFilterSerializer,
    ShiftSerializer,
    WorkSummarySerializer,
)
from shifts.validation import ShiftDecisionRequest, decide_shift, readable_shifts
from shifts.work_summary import describe_items, work_items, work_summary
from tracks.models import TrackViewKind
from tracks.permissions import COURIER_TRACK_READ
from tracks.selectors import last_positions, shift_track
from tracks.serializers import LastPositionSerializer, ShiftTrackSerializer
from tracks.services import record_track_view
from uploads.access import actor_from_request


class ShiftViewSet(
    OrgScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Shifts of the organization (W28 and W29 read them). Read-only: shifts are written by the
    `shift.open` and `shift.close` sync events; a supervisor's correction is #34."""

    queryset = Shift.objects.all()
    serializer_class = ShiftSerializer
    pagination_class = OperationsFleetPagination
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {
        "list": SHIFT_READ,
        "retrieve": SHIFT_READ,
        "approve": SHIFT_VALIDATE,
        "observe": SHIFT_VALIDATE,
        "positions": COURIER_TRACK_READ,
        "track": COURIER_TRACK_READ,
        "work_summary": SHIFT_READ,
    }
    code_lookup_field = "code"

    def get_serializer_class(self) -> type[ShiftSerializer]:
        return ShiftDetailSerializer if self.action == "retrieve" else ShiftSerializer

    def get_queryset(self) -> QuerySet[Any]:
        if getattr(self, "swagger_fake_view", False):
            return Shift.objects.none()
        scoped = super().get_queryset()
        actor = actor_from_request(self.request)
        if self.action == "list":
            organization = self.request.organization  # type: ignore[attr-defined]
            query = ShiftFilterSerializer(
                data=self.request.query_params, context={"timezone": organization.timezone}
            )
            query.is_valid(raise_exception=True)
            # Narrow by the requested filters first, so the per-row scope check below only
            # runs on the rows that could be returned (same rows, far fewer scope lookups).
            scoped = list_shifts(scoped, query.to_filters())
        elif self.action in {"retrieve", "track", "work_summary"}:
            try:
                scoped = scoped.filter(pk=UUID(str(self.kwargs.get("pk"))))
            except ValueError:
                raise Http404 from None
        elif self.action == "positions":
            scoped = scoped.filter(status=ShiftStatus.OPEN)
        scoped = readable_shifts(actor, scoped, self.required_permissions[self.action])
        if self.action == "retrieve":
            return scoped.select_related(
                "motorcycle", "organization", "courier", "opened_event", "closed_event"
            ).prefetch_related(
                "checks__item",
                Prefetch(
                    "motorcycle_uses",
                    queryset=ShiftMotorcycleUse.objects.select_related("motorcycle"),
                ),
            )
        return scoped

    @extend_schema(parameters=[ShiftFilterSerializer, OperationsSourceQuerySerializer])
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        if request.query_params.get("dashboard") == "operations":
            source_query = OperationsSourceQuerySerializer(data=request.query_params)
            source_query.is_valid(raise_exception=True)
            source_rows = selected_fleet_shifts(request.membership, source_query.validated_data)  # type: ignore[attr-defined]
            page = self.paginate_queryset(source_rows)
            response = self.get_paginated_response([])
            response.data["dashboard_sources"] = OperationsShiftSourceSerializer(
                page, many=True
            ).data
            return response
        return super().list(request, *args, **kwargs)

    @extend_schema(responses=LastPositionSerializer(many=True))
    @action(detail=False, methods=["get"], pagination_class=None, filter_backends=[])
    def positions(self, request: Request) -> Response:
        """Last position of every readable open shift that has one (W28). Not paged: bounded by
        the open shifts. Like `track`, it needs `courier_track.read` and leaves a view receipt."""
        rows = last_positions(self.get_queryset())
        record_track_view(actor_from_request(request), TrackViewKind.LIVE)
        return Response(LastPositionSerializer(rows, many=True).data)

    @extend_schema(responses=ShiftTrackSerializer)
    @action(detail=True, methods=["get"])
    def track(self, request: Request, pk: str | None = None) -> Response:
        """The track of one readable shift (W28 focus, W29): segments of non-voided sources in
        device order, plus how many segments wait in review."""
        shift = self.get_queryset().select_related("organization").first()
        if shift is None:
            raise Http404
        body = ShiftTrackSerializer(shift_track(shift)).data
        record_track_view(actor_from_request(request), TrackViewKind.TRACK, shift)
        return Response(body)

    @extend_schema(
        parameters=[
            OpenApiParameter("page", int, required=False),
            OpenApiParameter("page_size", int, required=False),
        ],
        responses=WorkSummarySerializer,
    )
    @action(
        detail=True,
        methods=["get"],
        url_path="work-summary",
        pagination_class=None,
        filter_backends=[],
    )
    def work_summary(self, request: Request, pk: str | None = None) -> Response:
        """What the courier did in a readable shift (W29): counts plus a server-paged list of the
        shift's effective sources (accepted, not voided; track segments and replies excluded)."""
        shift = self.get_queryset().select_related("organization").first()
        if shift is None:
            raise Http404
        paginator = StandardPagination()
        page = paginator.paginate_queryset(work_items(shift), request) or []
        items = paginator.get_paginated_response(describe_items(shift, page)).data
        summary = work_summary(shift)
        return Response(WorkSummarySerializer({**summary.__dict__, "items": items}).data)

    def _validate_shift(self, request: Request, pk: str | None, kind: str) -> Response:
        try:
            identifier = UUID(str(pk))
        except ValueError:
            raise Http404 from None
        body = ShiftDecisionRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        decision = decide_shift(
            actor_from_request(request),
            identifier,
            ShiftDecisionRequest(kind=kind, **body.validated_data),
        )
        return Response(ShiftDecisionSerializer(decision).data, status=201)

    @extend_schema(request=ShiftDecisionRequestSerializer, responses={201: ShiftDecisionSerializer})
    @action(detail=True, methods=["post"])
    def approve(self, request: Request, pk: str | None = None) -> Response:
        return self._validate_shift(request, pk, "approve")

    @extend_schema(request=ShiftDecisionRequestSerializer, responses={201: ShiftDecisionSerializer})
    @action(detail=True, methods=["post"])
    def observe(self, request: Request, pk: str | None = None) -> Response:
        return self._validate_shift(request, pk, "observe")
