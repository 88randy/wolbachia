from typing import Any

from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.request import Request
from rest_framework.response import Response

from core.views import OrgScopedViewSetMixin
from rules.band_serializers import (
    EntomologyBandQuerySerializer,
    EntomologyBandVersionCreateSerializer,
    EntomologyBandVersionSerializer,
)
from rules.band_services import BandVersionSpec, create_band_version
from rules.models import BandVersion
from rules.permissions import ENTOMOLOGY_BAND_VERSION_CREATE, ENTOMOLOGY_BAND_VERSION_READ


class EntomologyBandVersionViewSet(
    OrgScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet[Any],
):
    queryset = BandVersion.objects.all()
    serializer_class = EntomologyBandVersionSerializer
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {
        "list": ENTOMOLOGY_BAND_VERSION_READ,
        "retrieve": ENTOMOLOGY_BAND_VERSION_READ,
        "create": ENTOMOLOGY_BAND_VERSION_CREATE,
    }

    def get_queryset(self) -> QuerySet[BandVersion]:
        queryset = (
            super().get_queryset().order_by("-effective_from", "-created_at", "-revision", "-id")
        )
        if self.action == "list":
            query = EntomologyBandQuerySerializer(data=self.request.query_params)
            query.is_valid(raise_exception=True)
            queryset = queryset.filter(**query.validated_data)
        return queryset

    def get_serializer_class(self) -> type[serializers.BaseSerializer[Any]]:
        if self.action == "create":
            return EntomologyBandVersionCreateSerializer
        return EntomologyBandVersionSerializer

    @extend_schema(parameters=[EntomologyBandQuerySerializer])
    def list(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().list(request, *args, **kwargs)

    @extend_schema(
        request=EntomologyBandVersionCreateSerializer,
        responses={201: EntomologyBandVersionSerializer},
    )
    def create(self, request: Request, *args: object, **kwargs: object) -> Response:
        payload = self.get_serializer(data=request.data)
        payload.is_valid(raise_exception=True)
        values = payload.validated_data
        spec = BandVersionSpec(
            values["metric"], values["protocol"], values["bounds"], values["effective_from"]
        )
        version = create_band_version(request.organization, spec, request.user)  # type: ignore[attr-defined,arg-type]
        return Response(
            EntomologyBandVersionSerializer(version).data, status=status.HTTP_201_CREATED
        )
