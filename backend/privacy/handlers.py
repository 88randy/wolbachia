"""Sync event `privacy.notice_acknowledge` v1: the phone acknowledges the current notice (#120)."""

from typing import Any

from rest_framework import serializers

from core.exceptions import DomainError
from field_sync.exceptions import EventRejected
from field_sync.models import FieldEvent
from field_sync.registry import EventContext, EventHandler, register
from privacy.notice import DEFAULT_LOCALE, Acknowledgment, acknowledge

NOTICE_ACKNOWLEDGE_EVENT_TYPE = "privacy.notice_acknowledge"
NOTICE_EVENT_NOT_VOIDABLE = "privacy_notice_event_not_voidable"
# Final (`rejected`, never retried): the phone drops the queued acknowledgment and asks again.
NOTICE_CODES = (
    "privacy_notice_outdated",
    "privacy_notice_not_configured",
    "privacy_notice_purpose_unknown",
    NOTICE_EVENT_NOT_VOIDABLE,
)
MAX_PURPOSES = 10


class NoticeAcknowledgePayloadSerializer(serializers.Serializer[Any]):
    """`{version, locale, optional_purpose_consents: {purpose: bool}}`; no shift, no GPS."""

    version = serializers.CharField(max_length=40)
    locale = serializers.CharField(max_length=5, default=DEFAULT_LOCALE)
    optional_purpose_consents = serializers.DictField(
        child=serializers.BooleanField(), default=dict
    )

    def validate_optional_purpose_consents(self, value: dict[str, bool]) -> dict[str, bool]:
        if len(value) > MAX_PURPOSES:
            raise serializers.ValidationError("too_many", code="too_many")
        return value


def apply_notice_acknowledge(ctx: EventContext, data: dict[str, Any]) -> None:
    """Record the receipt once per person and version (a repeat is accepted and changes nothing).

    The envelope's `rules_version` / `catalog_version` are not checked: the acknowledgment depends
    on neither. A version that is no longer current is a final rejection.
    """
    try:
        acknowledge(
            ctx.user,
            ctx.organization,
            Acknowledgment(
                version=data["version"],
                channel="mobile",
                consents=data["optional_purpose_consents"],
                locale=data["locale"],
            ),
        )
    except DomainError as error:
        if error.code in NOTICE_CODES:
            raise EventRejected(error.code, {"version": data["version"]}) from error
        raise


def refuse_void(ctx: EventContext, voided_event: FieldEvent) -> None:
    """A receipt is evidence and insert-only: the phone cannot void it."""
    raise EventRejected(NOTICE_EVENT_NOT_VOIDABLE)


def register_notice_handlers() -> None:
    register(
        EventHandler(
            NOTICE_ACKNOWLEDGE_EVENT_TYPE,
            1,
            NoticeAcknowledgePayloadSerializer,
            apply_notice_acknowledge,
            on_void=refuse_void,
            codes=NOTICE_CODES,
            checks_shift=False,
        )
    )
