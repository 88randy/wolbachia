"""Only current print options and the immutable generation receipt are public."""

from typing import Any

from rest_framework import serializers

from core.serializers import OrgScopedModelSerializer
from reporting.models import MAX_QUANTITY, PAPERS, LabelPrintReceipt


class LabelQuerySerializer(serializers.Serializer[Any]):
    format = serializers.ChoiceField(choices=["pdf"], default="pdf")
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_QUANTITY, default=1)
    paper = serializers.ChoiceField(choices=PAPERS, default="label")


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
            "created_by",
            "created_at",
        ]
        read_only_fields = fields
