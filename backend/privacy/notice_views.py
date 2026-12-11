"""`GET /privacy-notice/` and `POST /privacy-notice/acknowledgments/` (any active member)."""

from typing import Any, cast

from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status, viewsets
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.request_context import requested_organization_slug
from core.views import OrgScopedViewSetMixin
from organizations.selectors import resolve_active_membership
from privacy.models import NoticeVersion
from privacy.notice import (
    DEFAULT_LOCALE,
    Acknowledgment,
    NoticeNotConfiguredError,
    NoticePublication,
    acknowledge,
    current_notice,
    has_receipt,
    notice_history,
    publish_notice_version,
)
from privacy.permissions import NOTICE_MANAGE


class NoticeSerializer(serializers.Serializer[Any]):
    version = serializers.CharField()
    locale = serializers.CharField()
    effective_from = serializers.DateTimeField()
    body = serializers.CharField()
    purposes = serializers.ListField(child=serializers.CharField())
    acknowledged = serializers.BooleanField()


class AcknowledgmentSerializer(serializers.Serializer[Any]):
    version = serializers.CharField(max_length=40)
    channel = serializers.ChoiceField(choices=["web", "mobile"])
    locale = serializers.CharField(max_length=5, default=DEFAULT_LOCALE)
    # Optional purposes, each true/false; an empty or missing map is a valid receipt.
    optional_purpose_consents = serializers.DictField(
        child=serializers.BooleanField(), default=dict
    )


class AcknowledgmentResultSerializer(serializers.Serializer[Any]):
    version = serializers.CharField(source="notice.version")
    channel = serializers.CharField()
    acknowledged_at = serializers.DateTimeField(source="created_at")
    consents = serializers.DictField(child=serializers.BooleanField())


class PrivacyNoticeView(APIView):
    uses_organization_header = True
    allows_pending_password_change = True

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "locale",
                str,
                required=False,
                description="Notice locale (`es-MX` or `en`); falls back to `es-MX` when the "
                "organization has no body in that locale.",
            )
        ],
        responses=NoticeSerializer,
    )
    def get(self, request: Request) -> Response:
        user = cast(User, request.user)
        membership = resolve_active_membership(user, requested_organization_slug(request))  # type: ignore[arg-type]
        locale = request.query_params.get("locale", DEFAULT_LOCALE)
        notice = current_notice(membership.organization, locale)
        if notice is None:
            raise NoticeNotConfiguredError
        data = {
            "version": notice.version,
            "locale": notice.locale,
            "effective_from": notice.effective_from,
            "body": notice.body,
            "purposes": notice.purposes,
            "acknowledged": has_receipt(user, notice),
        }
        return Response(NoticeSerializer(data).data)


class PrivacyNoticeAcknowledgmentView(APIView):
    uses_organization_header = True
    allows_pending_password_change = True

    @extend_schema(request=AcknowledgmentSerializer, responses=AcknowledgmentResultSerializer)
    def post(self, request: Request) -> Response:
        user = cast(User, request.user)
        membership = resolve_active_membership(user, requested_organization_slug(request))  # type: ignore[arg-type]
        payload = AcknowledgmentSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        ack = Acknowledgment(
            version=data["version"],
            channel=data["channel"],
            consents=data["optional_purpose_consents"],
            locale=data["locale"],
        )
        receipt = acknowledge(user, membership.organization, ack)
        return Response(AcknowledgmentResultSerializer(receipt).data)


class NoticeBodySerializer(serializers.Serializer[Any]):
    locale = serializers.CharField()
    body = serializers.CharField()


class NoticeHistorySerializer(serializers.Serializer[Any]):
    version = serializers.CharField()
    effective_from = serializers.DateTimeField()
    purposes = serializers.ListField(child=serializers.CharField())
    created_by_id = serializers.UUIDField(allow_null=True)
    created_by_name = serializers.CharField(allow_null=True)
    created_at = serializers.DateTimeField()
    bodies = NoticeBodySerializer(many=True)


class NoticePublishSerializer(serializers.Serializer[Any]):
    version = serializers.RegexField(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$")
    # es-MX is required; the English body is optional (the notice then falls back to es-MX).
    body_es_mx = serializers.CharField(max_length=50000)
    body_en = serializers.CharField(max_length=50000, required=False, allow_blank=True, default="")
    purposes = serializers.ListField(
        child=serializers.RegexField(r"^[a-z][a-z0-9_]{0,31}$"),
        required=False,
        default=list,
        max_length=10,
    )
    effective_from = serializers.DateTimeField(required=False)

    def validate_purposes(self, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise serializers.ValidationError("duplicate", code="duplicate")
        return value


@method_decorator(never_cache, name="dispatch")
class NoticeVersionViewSet(OrgScopedViewSetMixin, viewsets.GenericViewSet[Any]):
    """`/privacy-notice/versions/`: publish a version (insert-only) and list the history."""

    queryset = NoticeVersion.objects.all()
    serializer_class = NoticeHistorySerializer
    pagination_class = None
    http_method_names = ["get", "head", "post", "options"]
    required_permissions = {"list": NOTICE_MANAGE, "create": NOTICE_MANAGE}

    @extend_schema(responses=NoticeHistorySerializer(many=True))
    def list(self, request: Request) -> Response:
        return Response(
            NoticeHistorySerializer(notice_history(request.organization), many=True).data  # type: ignore[attr-defined]
        )

    @extend_schema(request=NoticePublishSerializer, responses={201: NoticeHistorySerializer})
    def create(self, request: Request) -> Response:
        payload = NoticePublishSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        publish_notice_version(
            cast(User, request.user),
            request.organization,  # type: ignore[attr-defined]
            NoticePublication(
                version=data["version"],
                body_es_mx=data["body_es_mx"].strip(),
                body_en=data["body_en"].strip(),
                purposes=tuple(data["purposes"]),
                effective_from=data.get("effective_from"),
            ),
        )
        published = next(
            row
            for row in notice_history(request.organization)  # type: ignore[attr-defined]
            if row["version"] == data["version"]
        )
        return Response(NoticeHistorySerializer(published).data, status=status.HTTP_201_CREATED)
