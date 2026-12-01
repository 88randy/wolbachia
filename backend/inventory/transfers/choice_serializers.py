"""Bounded transfer-action form reads; UUIDs remain wire identities, not labels."""

from typing import Any

from rest_framework import serializers


class TransferPreparationQuerySerializer(serializers.Serializer[Any]):
    action = serializers.ChoiceField(choices=["create", "dispatch"], default="create")
    search = serializers.CharField(required=False, allow_blank=True, max_length=200)


class TransferPreparationLocationQuerySerializer(TransferPreparationQuerySerializer):
    counterpart = serializers.UUIDField(required=False)


class TransferPreparationStockQuerySerializer(TransferPreparationQuerySerializer):
    origin = serializers.UUIDField()
    destination = serializers.UUIDField()


class TransferPreparationLocationSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    code = serializers.CharField()
    name = serializers.CharField()
    version_id = serializers.UUIDField()
    revision = serializers.IntegerField()


class TransferPreparationBlockerSerializer(serializers.Serializer[Any]):
    code = serializers.CharField()
    params = serializers.DictField()


class TransferPreparationStockSerializer(serializers.Serializer[Any]):
    lot_id = serializers.UUIDField()
    lot_code = serializers.CharField()
    piece_id = serializers.UUIDField(allow_null=True)
    piece_code = serializers.CharField(allow_null=True)
    piece_ordinal = serializers.IntegerField(allow_null=True, min_value=1)
    unit_version_id = serializers.UUIDField()
    unit = serializers.CharField()
    supply_label = serializers.CharField()
    identity_kind = serializers.ChoiceField(choices=["lot", "piece"])
    lot_version_id = serializers.UUIDField()
    lot_revision = serializers.IntegerField()
    origin_version_id = serializers.UUIDField()
    destination_version_id = serializers.UUIDField()
    available = serializers.CharField()
    blocked_by = TransferPreparationBlockerSerializer(many=True)
