"""Bundle producer of the current privacy notice, so the phone can show it offline (#120)."""

from typing import Any

from rest_framework import serializers

from field_sync.producers import BundleProducer, ProducerContext, register
from privacy.models import NoticeVersion
from privacy.notice import current_notice


class NoticeBundleSerializer(serializers.Serializer[Any]):
    version = serializers.CharField()
    locale = serializers.CharField()
    effective_from = serializers.DateTimeField()
    body = serializers.CharField()
    purposes = serializers.ListField(child=serializers.CharField())


def build_privacy_notice(ctx: ProducerContext) -> list[dict[str, Any]]:
    """Every locale row of the current version (es-MX always, English when published)."""
    current = current_notice(ctx.organization)
    if current is None:
        return []
    rows = NoticeVersion.objects.filter(
        organization=ctx.organization, version=current.version
    ).order_by("locale")
    return [
        {
            "version": row.version,
            "locale": row.locale,
            "effective_from": row.effective_from,
            "body": row.body,
            "purposes": row.purposes,
            # Organization-wide: no center or quadrant applies.
            "organization_id": str(row.organization_id),
            "center_id": None,
            "quadrant_id": None,
        }
        for row in rows
    ]


def register_privacy_notice_producer() -> None:
    register(BundleProducer("privacy_notice", 1, build_privacy_notice, NoticeBundleSerializer))
