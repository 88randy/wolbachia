"""Only current print options and the immutable generation receipt are public."""

from typing import Any

from rest_framework import serializers

from core.serializers import OrgScopedModelSerializer
from core.void_reason import VOID_REASON_MAX_LENGTH
from reporting.models import MAX_QUANTITY, PAPERS, LabelApplication, LabelPrintReceipt


class LabelQuerySerializer(serializers.Serializer[Any]):
    format = serializers.ChoiceField(choices=["pdf"], default="pdf")
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_QUANTITY, default=1)
    paper = serializers.ChoiceField(choices=PAPERS, default="label")
    # Required from the second print of a record: a `label-reprint-reason` catalog item code.
    reason = serializers.CharField(required=False, max_length=64)
    reason_text = serializers.CharField(
        required=False, allow_blank=True, max_length=VOID_REASON_MAX_LENGTH, trim_whitespace=False
    )


class LabelApplicationRequestSerializer(serializers.Serializer[Any]):
    client_uuid = serializers.UUIDField()
    # The scanned QR payload, `wbf:1:<kind>:<uuid>`.
    code = serializers.CharField(max_length=100)
    device_time = serializers.DateTimeField()


class LabelApplicationSerializer(OrgScopedModelSerializer):
    class Meta:
        model = LabelApplication
        fields = [
            "id",
            "client_uuid",
            "resource_type",
            "resource_id",
            "code",
            "receipt",
            "device_time",
            "server_received_at",
            "created_by",
            "created_at",
        ]
        read_only_fields = fields


class LabelPrintReceiptSerializer(OrgScopedModelSerializer):
    class Meta:
        model = LabelPrintReceipt
        fields = [
            "id",
            "resource_type",
            "resource_id",
            "code",
            "template_version",
            "paper",
            "quantity",
            "width_mm",
            "height_mm",
            "artifact_sha256",
            "reason",
            "reason_text",
            "created_by",
            "created_at",
        ]
        read_only_fields = fields
