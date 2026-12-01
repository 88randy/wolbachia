"""Fuel input contract, without PostgreSQL."""

from datetime import UTC, datetime

import pytest
from drf_spectacular.generators import SchemaGenerator

from fleet.payloads import FuelLoadPayloadSerializer
from fleet.serializers import FuelFilterSerializer


@pytest.mark.parametrize("field", ["litres", "amount"])
@pytest.mark.parametrize("value", ["NaN", "Infinity", "-Infinity", "0", "-1"])
def test_fuel_requires_positive_finite_values(field, value):
    payload = {
        "motorcycle_id": "M-03",
        "litres": "1.000",
        "amount": "25.00",
        "currency": "MXN",
        "odometer_km": 12000,
        "receipt_upload_id": None,
        "is_full_refill": True,
        field: value,
    }
    serializer = FuelLoadPayloadSerializer(data=payload)
    assert not serializer.is_valid()
    assert field in serializer.errors


def test_schema_one_identifier_is_a_code_and_receipt_is_explicit():
    serializer = FuelLoadPayloadSerializer(
        data={
            "motorcycle_id": "M-03",
            "litres": "1.000",
            "amount": "25.00",
            "currency": "MXN",
            "odometer_km": 999999,
            "receipt_upload_id": None,
            "is_full_refill": False,
        }
    )
    assert serializer.is_valid(), serializer.errors
    assert serializer.validated_data["motorcycle_id"] == "M-03"
    assert serializer.validated_data["receipt_upload_id"] is None


def test_service_due_date_cannot_overflow_the_published_date_contract():
    from core.exceptions import FieldValidationError
    from fleet.serializers import ServiceWriteSerializer

    serializer = ServiceWriteSerializer(
        data={
            "kind": "routine",
            "performed_at": "9999-12-31",
            "odometer_km": 10,
            "service_interval_days": 1,
        }
    )
    with pytest.raises(FieldValidationError) as error:
        serializer.is_valid(raise_exception=True)
    assert error.value.fields == {"service_interval_days": [{"code": "out_of_range", "params": {}}]}


def test_fuel_source_schema_preserves_both_date_from_modes():
    schema = SchemaGenerator(urlconf="config.urls").get_schema(request=None, public=True)
    parameters = schema["paths"]["/api/v1/fuel-loads/"]["get"]["parameters"]
    date_from = [parameter for parameter in parameters if parameter["name"] == "date_from"]
    assert len(date_from) == 1
    assert date_from[0]["schema"] == {"type": "string"}
    assert "datetime" in date_from[0]["description"]
    assert "dashboard=operations" in date_from[0]["description"]
    by_name = {parameter["name"]: parameter for parameter in parameters}
    assert by_name["date_before"]["schema"] == {"type": "string", "format": "date-time"}
    assert by_name["date_to"]["schema"] == {"type": "string", "format": "date"}


def test_fuel_default_filter_preserves_aware_capture_bounds():
    query = FuelFilterSerializer(
        data={
            "date_from": "2026-01-05T01:15:00-06:00",
            "date_before": "2026-01-05T02:15:00-06:00",
        }
    )
    assert query.is_valid(), query.errors
    assert query.validated_data["date_from"] == datetime(2026, 1, 5, 7, 15, tzinfo=UTC)
    assert query.validated_data["date_before"] == datetime(2026, 1, 5, 8, 15, tzinfo=UTC)
