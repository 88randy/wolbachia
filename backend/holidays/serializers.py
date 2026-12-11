from typing import Any

from rest_framework import serializers

from holidays.business_days import MAX_DAYS
from holidays.models import HolidayCalendarVersion
from organizations.validators import validate_country_code

MAX_ENTRIES = 60


def _field_error(field: str, code: str) -> serializers.ValidationError:
    return serializers.ValidationError({field: [serializers.ErrorDetail(code, code=code)]})


class HolidayEntrySerializer(serializers.Serializer[Any]):
    date = serializers.DateField()
    # An i18n key for seeded sets, or free text an admin typed; at least one.
    name_key = serializers.RegexField(
        r"^holidays\.name\.[a-z][a-zA-Z0-9]{0,47}$", required=False, default=""
    )
    name = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    # Organization overlays only: `true` takes a day of the country set off this organization.
    removed = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs["removed"] and not attrs["name_key"] and not attrs["name"]:
            raise _field_error("name", "required")
        return attrs


class HolidayCalendarWriteSerializer(serializers.Serializer[Any]):
    year = serializers.IntegerField(min_value=2000, max_value=2100)
    expected_revision = serializers.IntegerField(min_value=0)
    # DRF passes `max_length` to the ListSerializer; the stubs do not know it.
    dates = HolidayEntrySerializer(many=True, allow_empty=True, max_length=MAX_ENTRIES)  # type: ignore[call-arg]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        days = [entry["date"] for entry in attrs["dates"]]
        if any(day.year != attrs["year"] for day in days):
            raise _field_error("dates", "holiday_date_outside_year")
        if len(set(days)) != len(days):
            raise _field_error("dates", "holiday_date_duplicate")
        return attrs


class CountryHolidayCalendarWriteSerializer(HolidayCalendarWriteSerializer):
    country = serializers.CharField(validators=[validate_country_code])

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        attrs = super().validate(attrs)
        if any(entry["removed"] for entry in attrs["dates"]):
            raise _field_error("dates", "holiday_removal_not_allowed")
        return attrs


class HolidayCalendarVersionSerializer(serializers.ModelSerializer[HolidayCalendarVersion]):
    dates = HolidayEntrySerializer(many=True, read_only=True)

    class Meta:
        model = HolidayCalendarVersion
        fields = ["id", "country", "year", "revision", "dates", "created_at"]
        read_only_fields = fields


class OrganizationHolidayCalendarsSerializer(serializers.Serializer[Any]):
    """The organization's country sets (read-only here) and its own overlays, current revisions."""

    country = serializers.CharField()
    national = HolidayCalendarVersionSerializer(many=True)
    local = HolidayCalendarVersionSerializer(many=True)


class CountryQuerySerializer(serializers.Serializer[Any]):
    country = serializers.CharField(required=False, validators=[validate_country_code])


class BusinessDaysQuerySerializer(serializers.Serializer[Any]):
    from_ = serializers.DateField()
    add = serializers.IntegerField(min_value=0, max_value=MAX_DAYS)

    def get_fields(self) -> dict[str, serializers.Field[Any, Any, Any, Any]]:
        fields = super().get_fields()
        fields["from"] = fields.pop("from_")
        return fields


class BusinessDaysSerializer(BusinessDaysQuerySerializer):
    date = serializers.DateField()
