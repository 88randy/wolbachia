"""B33 request contracts and immutable authored results."""

from typing import Any, cast
from uuid import UUID

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.author_names import AuthorNamesMixin
from geography.decisions.models import (
    QuadrantClosure,
    QuadrantClosureVoid,
    ThirdPartyIntervention,
)
from geography.serializers import PointVersionSerializer
from ovitraps.lifecycle.models import RelocationDecision


class RevisionRequestSerializer(serializers.Serializer[Any]):
    expected_revision = serializers.IntegerField(min_value=0)


class RelocationDecisionRequestSerializer(RevisionRequestSerializer):
    reason = serializers.CharField(max_length=1000, trim_whitespace=False)


class RelocationDecisionSerializer(
    AuthorNamesMixin, serializers.ModelSerializer[RelocationDecision]
):
    class Meta:
        model = RelocationDecision
        fields = [
            "id",
            "proposal",
            "event",
            "decision",
            "reason",
            "revision",
            "decided_at",
            "published_point_version",
            "created_by",
            "created_at",
        ]
        read_only_fields = fields


class NextDayTaskSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField(source="task_id")
    code = serializers.CharField(source="task.code")
    due_date = serializers.DateField(source="task.due_date")


class RelocationDecisionResultSerializer(serializers.Serializer[Any]):
    decision = RelocationDecisionSerializer()
    point_version = PointVersionSerializer(allow_null=True)
    next_day_task = NextDayTaskSerializer(allow_null=True)
    warnings = serializers.ListField(child=serializers.DictField())


class QuadrantClosureSerializer(AuthorNamesMixin, serializers.ModelSerializer[QuadrantClosure]):
    revision = serializers.IntegerField(source="quadrant_version.revision", read_only=True)
    inherited_from = serializers.SerializerMethodField()

    @extend_schema_field(serializers.UUIDField(allow_null=True))
    def get_inherited_from(self, closure: QuadrantClosure) -> str | None:
        return cast("str | None", closure.readiness_snapshot.get("inherited_from"))

    class Meta:
        model = QuadrantClosure
        fields = [
            "id",
            "quadrant_version",
            "closed_at",
            "revision",
            "inherited_from",
            "created_by",
            "created_at",
        ]
        read_only_fields = fields


class ReopenRequestSerializer(RevisionRequestSerializer):
    reason = serializers.CharField(max_length=1000, trim_whitespace=False)


class QuadrantReopeningSerializer(
    AuthorNamesMixin, serializers.ModelSerializer[QuadrantClosureVoid]
):
    class Meta:
        model = QuadrantClosureVoid
        fields = ["id", "closure", "reason", "created_by", "created_at"]
        read_only_fields = fields


class ClosureTargetSerializer(serializers.Serializer[Any]):
    """Typed route target of a blocker; the client builds the route, the API sends no URL."""

    kind = serializers.ChoiceField(
        choices=("point", "removal", "relocation", "review_item", "incident")
    )
    id = serializers.CharField()
    code = serializers.CharField(allow_blank=True)


class ClosureBlockerSerializer(serializers.Serializer[Any]):
    reason = serializers.CharField()
    permission = serializers.CharField()
    id = serializers.CharField(required=False)
    code = serializers.CharField(required=False)
    link = serializers.CharField(allow_blank=True)
    target = ClosureTargetSerializer(required=False)
    task_id = serializers.UUIDField(required=False)
    task_due_date = serializers.DateField(required=False)


class QuadrantReadinessSerializer(serializers.Serializer[Any]):
    quadrant_id = serializers.UUIDField()
    quadrant_version_id = serializers.UUIDField()
    revision = serializers.IntegerField(min_value=1)
    is_closed = serializers.BooleanField()
    can_close = serializers.BooleanField()
    blockers = ClosureBlockerSerializer(many=True)
    closure = QuadrantClosureSerializer(allow_null=True)


class InterventionRequestSerializer(serializers.Serializer[Any]):
    type = serializers.UUIDField()
    product = serializers.CharField(max_length=200)
    source = serializers.CharField(max_length=200)  # type: ignore[assignment]  # Required wire name overlaps DRF Field.source.
    blocks = serializers.ListField(child=serializers.UUIDField(), allow_empty=False)
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    other_text = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=1000
    )


class InterventionSerializer(AuthorNamesMixin, serializers.ModelSerializer[ThirdPartyIntervention]):
    blocks = serializers.SerializerMethodField()

    def get_blocks(self, obj: ThirdPartyIntervention) -> list[UUID]:
        return [link.block_id for link in obj.blocks.all()]

    class Meta:
        model = ThirdPartyIntervention
        fields = [
            "id",
            "type",
            "type_code",
            "type_label",
            "product",
            "source",
            "blocks",
            "date_from",
            "date_to",
            "other_text",
            "created_by",
            "created_at",
        ]
        read_only_fields = fields


class InterventionQuerySerializer(serializers.Serializer[Any]):
    type = serializers.UUIDField(required=False)
    block = serializers.UUIDField(required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
