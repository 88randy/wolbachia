from datetime import datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.exceptions import FieldValidationError
from core.serializers import OrgScopedModelSerializer
from reviews.detail_serializers import ShiftValidationSerializer
from reviews.serializers import ShiftDecisionSerializer
from shifts.models import MotorcycleCheck, Shift, ShiftMotorcycleUse, ShiftStatus
from shifts.selectors import ShiftFilters


class MotorcycleCheckSerializer(OrgScopedModelSerializer):
    """One checklist line; `item_code` is the code of the catalog item."""

    item_code = serializers.CharField(source="item.code", read_only=True)

    class Meta:
        model = MotorcycleCheck
        fields = ["id", "item", "item_code", "result", "note"]
        read_only_fields = fields


class MotorcycleUseSerializer(OrgScopedModelSerializer):
    """One motorcycle's segment of a shift. Times are the phone's clock; `reason_code` is empty on
    the first segment. No user-facing text."""

    motorcycle_code = serializers.CharField(source="motorcycle.code", read_only=True)

    class Meta:
        model = ShiftMotorcycleUse
        fields = [
            "id",
            "sequence",
            "motorcycle",
            "motorcycle_code",
            "started_at_device",
            "ended_at_device",
            "start_km",
            "end_km",
            "reason_code",
        ]
        read_only_fields = fields


class ShiftMotorcycleUseSerializer(MotorcycleUseSerializer):
    """A segment inside the shift detail, with the incidents reported about its motorcycle."""

    incident_codes = serializers.ListField(child=serializers.CharField(), read_only=True)

    class Meta(MotorcycleUseSerializer.Meta):
        fields = [*MotorcycleUseSerializer.Meta.fields, "incident_codes"]
        read_only_fields = fields


class MotorcycleUseHistorySerializer(MotorcycleUseSerializer):
    """A segment in a motorcycle's history: which shift it belonged to."""

    shift_code = serializers.CharField(source="shift.code", read_only=True)

    class Meta(MotorcycleUseSerializer.Meta):
        fields = [*MotorcycleUseSerializer.Meta.fields, "shift", "shift_code"]
        read_only_fields = fields


class ShiftSerializer(OrgScopedModelSerializer):
    """A shift as the supervisor sees it. Times marked `_device` are the phone's clock; the events
    (`opened_event`, `closed_event`) carry the server receipt time. No user-facing text."""

    motorcycle_code = serializers.CharField(source="motorcycle.code", read_only=True)
    # Keep the existing schema default after moving the conditional uniqueness off Shift.
    status = serializers.ChoiceField(
        choices=ShiftStatus.choices, read_only=True, default=ShiftStatus.OPEN
    )
    checks = MotorcycleCheckSerializer(many=True, read_only=True)

    class Meta:
        model = Shift
        fields = [
            "id",
            "code",
            "courier",
            "device",
            "motorcycle",
            "motorcycle_code",
            "status",
            "opened_at_device",
            "opened_event",
            "odometer_open_km",
            "open_note",
            "closed_at_device",
            "closed_event",
            "odometer_close_km",
            "close_note",
            "checks",
            "created_at",
        ]
        read_only_fields = fields


class ShiftDetailSerializer(ShiftSerializer):
    validation = serializers.SerializerMethodField()
    validation_timeline = serializers.SerializerMethodField()
    motorcycle_uses = serializers.SerializerMethodField()

    class Meta(ShiftSerializer.Meta):
        fields = [
            *ShiftSerializer.Meta.fields,
            "validation",
            "validation_timeline",
            "motorcycle_uses",
        ]
        read_only_fields = fields

    @extend_schema_field(ShiftValidationSerializer)
    def get_validation(self, obj: Shift) -> dict[str, Any]:
        from shifts.validation import validation_projection

        return validation_projection(obj)

    @extend_schema_field(ShiftMotorcycleUseSerializer(many=True))
    def get_motorcycle_uses(self, obj: Shift) -> list[dict[str, Any]]:
        from incidents.selectors import motorcycle_use_incident_codes

        uses = list(obj.motorcycle_uses.all())
        member = self.context["request"].membership
        codes = motorcycle_use_incident_codes(member, obj, uses)
        for use in uses:
            use.incident_codes = codes[use.pk]  # type: ignore[attr-defined]
        return list(ShiftMotorcycleUseSerializer(uses, many=True, context=self.context).data)

    @extend_schema_field(ShiftDecisionSerializer(many=True))
    def get_validation_timeline(self, obj: Shift) -> list[dict[str, Any]]:
        return list(
            ShiftDecisionSerializer(
                obj.decisions.order_by("revision").prefetch_related("replies"), many=True
            ).data
        )


class WorkItemLinkSerializer(serializers.Serializer[Any]):
    kind = serializers.ChoiceField(choices=["ovitrap", "sampling_point", "permit", "incident"])
    code = serializers.CharField()


class WorkItemSerializer(serializers.Serializer[Any]):
    """One effective source of the shift. `code` is the human code of the record it concerns."""

    id = serializers.UUIDField()
    type = serializers.CharField()
    code = serializers.CharField(allow_null=True)
    device_time = serializers.DateTimeField()
    status = serializers.CharField()
    link = WorkItemLinkSerializer(allow_null=True)


class WorkItemPageSerializer(serializers.Serializer[Any]):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = WorkItemSerializer(many=True)


class WorkSummaryIncidentSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    code = serializers.CharField()


class WorkSummarySerializer(serializers.Serializer[Any]):
    """W29: counts of what the courier did in the shift and a server-paged list of it."""

    points = serializers.IntegerField(min_value=0)
    readings = serializers.IntegerField(min_value=0)
    placements = serializers.IntegerField(min_value=0)
    checks = serializers.IntegerField(min_value=0)
    removals = serializers.IntegerField(min_value=0)
    releases = serializers.IntegerField(min_value=0)
    incidents = WorkSummaryIncidentSerializer(many=True)
    items = WorkItemPageSerializer()


class ShiftFilterSerializer(serializers.Serializer[Any]):
    """Query parameters of `GET /shifts/`. `date_from` and `date_to` are inclusive calendar dates
    in the organization's time zone, compared with the phone's opening time."""

    status = serializers.ChoiceField(choices=ShiftStatus.choices, required=False)
    courier = serializers.UUIDField(required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        date_from, date_to = attrs.get("date_from"), attrs.get("date_to")
        if date_from is not None and date_to is not None and date_from > date_to:
            raise FieldValidationError("date_to", "date_range_inverted")
        return attrs

    def to_filters(self) -> ShiftFilters:
        """The validated query as `ShiftFilters`, dates turned into instants of the organization's
        time zone (`context["timezone"]`)."""
        data = self.validated_data
        zone = ZoneInfo(self.context["timezone"])
        date_from, date_to = data.get("date_from"), data.get("date_to")
        return ShiftFilters(
            status=data.get("status"),
            courier=data.get("courier"),
            opened_from=None if date_from is None else datetime.combine(date_from, time.min, zone),
            opened_before=(
                None
                if date_to is None
                else datetime.combine(date_to + timedelta(days=1), time.min, zone)
            ),
        )
