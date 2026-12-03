"""`GET /privacy-notice/` and `POST /privacy-notice/acknowledgments/` (any active member)."""

from typing import Any, cast

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.request_context import requested_organization_slug
from organizations.selectors import resolve_active_membership
from privacy.notice import (
    DEFAULT_LOCALE,
    Acknowledgment,
    NoticeNotConfiguredError,
    acknowledge,
    current_notice,
    has_receipt,
)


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

    @extend_schema(responses=NoticeSerializer)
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
