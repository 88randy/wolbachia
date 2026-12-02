"""Payload serializers of `shift.open` and `shift.close` (validated by the sync pipeline)."""

from typing import Any

from rest_framework import serializers

from catalogs.models import CODE_MAX_LENGTH as ITEM_CODE_MAX_LENGTH
from shifts.models import CODE_MAX_LENGTH, NOTE_MAX_LENGTH, CheckResult

# A motorcycle checklist has a handful of lines; the cap only stops abuse.
MAX_CHECKS = 50
MAX_EVIDENCE = 10


class CheckPayloadSerializer(serializers.Serializer[Any]):
    """One checklist line: the catalog item (by its `code`), the result and an optional note."""

    item = serializers.CharField(max_length=ITEM_CODE_MAX_LENGTH)
    result = serializers.ChoiceField(choices=CheckResult.choices)
    note = serializers.CharField(
        max_length=NOTE_MAX_LENGTH, required=False, allow_blank=True, default=""
    )


class ShiftOpenPayloadSerializer(serializers.Serializer[Any]):
    """`{motorcycle_code, odometer_km, checks[], note?, evidence_ids?[]}`. The shift id is the envelope's
    `shift_id`. The upper bound of `odometer_km` is checked by the handler (`odometer_out_of_range`)."""

    motorcycle_code = serializers.CharField(max_length=CODE_MAX_LENGTH, trim_whitespace=True)
    odometer_km = serializers.IntegerField(min_value=0)
    checks = serializers.ListField(
        child=CheckPayloadSerializer(), allow_empty=True, max_length=MAX_CHECKS
    )
    note = serializers.CharField(
        max_length=NOTE_MAX_LENGTH, required=False, allow_blank=True, default=""
    )
    # Declared odometer photos: the upload UUIDs are linked after the verdict (uploads.linking).
    evidence_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=MAX_EVIDENCE, default=list
    )


class ShiftClosePayloadSerializer(serializers.Serializer[Any]):
    """`{odometer_km, note?}`. The shift is the envelope's `shift_id`."""

    odometer_km = serializers.IntegerField(min_value=0)
    note = serializers.CharField(
        max_length=NOTE_MAX_LENGTH, required=False, allow_blank=True, default=""
    )


class ShiftMotorcycleChangePayloadSerializer(serializers.Serializer[Any]):
    """End the current motorcycle use and retain the replacement's opening observations."""

    from_motorcycle_code = serializers.CharField(max_length=CODE_MAX_LENGTH)
    from_odometer_km = serializers.IntegerField(min_value=0)
    to_motorcycle_code = serializers.CharField(max_length=CODE_MAX_LENGTH)
    to_odometer_km = serializers.IntegerField(min_value=0)
    reason_code = serializers.CharField(max_length=ITEM_CODE_MAX_LENGTH)
    note = serializers.CharField(
        max_length=NOTE_MAX_LENGTH, required=False, allow_blank=True, default=""
    )
    to_checks = serializers.ListField(
        child=CheckPayloadSerializer(), allow_empty=True, max_length=MAX_CHECKS
    )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs["from_motorcycle_code"] == attrs["to_motorcycle_code"]:
            raise serializers.ValidationError(
                {"to_motorcycle_code": "The replacement motorcycle must differ."},
                code="same_motorcycle",
            )
        return attrs


class ShiftObservationReplyPayloadSerializer(serializers.Serializer[Any]):
    """`{decision_id, note?, evidence_ids?[]}`: at least one of note or evidence. The shift is the
    envelope's `shift_id`."""

    decision_id = serializers.UUIDField()
    note = serializers.CharField(
        max_length=NOTE_MAX_LENGTH, required=False, allow_blank=True, default=""
    )
    evidence_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=MAX_EVIDENCE, default=list
    )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        attrs["note"] = attrs["note"].strip()
        if not attrs["note"] and not attrs["evidence_ids"]:
            raise serializers.ValidationError(
                {"note": "A note or evidence is required."}, code="reply_empty"
            )
        return attrs
