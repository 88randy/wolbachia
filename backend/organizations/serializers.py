"""Organization configuration and explicit scope API contracts."""

from typing import Any

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.author_names import AuthorNameField
from core.serializers import OrgScopedModelSerializer
from organizations.currency import CURRENCY_REASON_MAX_LENGTH, CURRENCY_REASON_MIN_LENGTH
from organizations.models import Center, Membership, Organization, Profile
from organizations.registries import LocaleField
from organizations.validators import validate_e164, validate_permission_code, validate_timezone

CENTER_REASON_MIN_LENGTH = 5


class MeUserSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    username = serializers.CharField()
    email = serializers.EmailField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()


class MeNationalIdTypeSerializer(serializers.Serializer[Any]):
    code = serializers.CharField()
    label_key = serializers.CharField()
    pattern = serializers.CharField()


class MeOrganizationSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    slug = serializers.SlugField()
    name = serializers.CharField()
    country = serializers.CharField()
    timezone = serializers.CharField()
    languages = serializers.ListField(child=serializers.CharField())
    epi_week = serializers.ChoiceField(choices=["iso", "mmwr"])
    currency = serializers.CharField()
    label_phone = serializers.CharField(allow_blank=True)
    support_contact = serializers.CharField(allow_blank=True)
    logo_url = serializers.SerializerMethodField()
    # The country's national ID definition (#462); null hides the field in the clients.
    national_id_type = serializers.SerializerMethodField()

    @extend_schema_field(MeNationalIdTypeSerializer(allow_null=True))
    def get_national_id_type(self, organization: Organization) -> dict[str, str] | None:
        from accounts.national_ids import type_for_country

        definition = type_for_country(organization.country)
        return None if definition is None else MeNationalIdTypeSerializer(definition).data

    def get_logo_url(self, organization: Organization) -> str | None:
        return "/api/v1/organization/logo/" if organization.logo_content else None


class MeOrganizationChoiceSerializer(serializers.Serializer[Any]):
    slug = serializers.SlugField()
    name = serializers.CharField()


class MeProfileSerializer(serializers.Serializer[Any]):
    slug = serializers.SlugField()
    label_es = serializers.CharField()
    label_en = serializers.CharField()


class ScopeDimensionSerializer(serializers.Serializer[Any]):
    mode = serializers.ChoiceField(choices=["none", "selected", "all"])
    ids = serializers.ListField(child=serializers.CharField(), allow_empty=True)


class MeScopeSerializer(serializers.Serializer[Any]):
    centers = ScopeDimensionSerializer()
    quadrants = ScopeDimensionSerializer()

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        from organizations.scope import normalize_scope

        try:
            return dict(normalize_scope(attrs))
        except ValueError as error:
            raise serializers.ValidationError("Invalid scope.", code="invalid_scope") from error


class MeLimitsSerializer(serializers.Serializer[Any]):
    void_reason_min_length = serializers.IntegerField()
    void_reason_max_length = serializers.IntegerField()


class MeAuthPolicySerializer(serializers.Serializer[Any]):
    web_session_seconds = serializers.IntegerField()


class MeSupportSerializer(serializers.Serializer[Any]):
    contact = serializers.CharField(allow_blank=True)
    work_phone = serializers.CharField(allow_blank=True)


class MeNoticeSerializer(serializers.Serializer[Any]):
    version = serializers.CharField()
    acknowledged = serializers.BooleanField()


class MapViewStateSerializer(serializers.Serializer[Any]):
    """Initial map view (#462): `source` is `center`, `organization`, `quadrants` or `extract`."""

    longitude = serializers.FloatField()
    latitude = serializers.FloatField()
    zoom = serializers.FloatField()
    bounds = serializers.ListField(child=serializers.FloatField(), allow_null=True)
    source = serializers.CharField(help_text="center, organization, quadrants or extract")


class MeSerializer(serializers.Serializer[Any]):
    """`organization` is null when the user has several organizations and sent no header.

    `map_view` is the view of the caller's center (the one center its scope is limited to, else
    the organization), null when nothing can place it.
    """

    user = MeUserSerializer()
    organization = MeOrganizationSerializer(allow_null=True)
    profiles = MeProfileSerializer(many=True)
    permissions = serializers.ListField(child=serializers.CharField())
    scope = MeScopeSerializer()
    organizations = MeOrganizationChoiceSerializer(many=True)
    limits = MeLimitsSerializer()
    auth_policy = MeAuthPolicySerializer()
    support = MeSupportSerializer(allow_null=True)
    notice = MeNoticeSerializer(allow_null=True)
    map_view = MapViewStateSerializer(allow_null=True)
    is_platform_admin = serializers.BooleanField()
    must_change_password = serializers.BooleanField(source="user.must_change_password")


CENTER_ADMIN_ONLY_FIELDS = (
    "deactivated_at",
    "deactivated_reason",
    "deactivated_by_name",
    "quadrant_count",
    "warehouse_count",
    "motorcycle_count",
)


class CenterAdminSerializer(OrgScopedModelSerializer):
    """A center as the organization admin manages it; counts come from the queryset annotation.

    Served only to holders of `center.update` or `center.deactivate`; every other reader gets
    `CenterSerializer`, the same shape with the admin-only fields null.
    """

    quadrant_count = serializers.IntegerField(read_only=True, allow_null=True, default=0)
    warehouse_count = serializers.IntegerField(read_only=True, allow_null=True, default=0)
    motorcycle_count = serializers.IntegerField(read_only=True, allow_null=True, default=0)
    deactivated_reason = serializers.CharField(read_only=True, allow_null=True)
    deactivated_by_name = AuthorNameField("deactivated_by")

    class Meta:
        model = Center
        fields = [
            "id",
            "code",
            "name",
            "is_active",
            "created_at",
            "updated_at",
            "deactivated_at",
            "deactivated_reason",
            "deactivated_by_name",
            "quadrant_count",
            "warehouse_count",
            "motorcycle_count",
        ]
        read_only_fields = fields


class CenterSerializer(CenterAdminSerializer):
    """A center for any `center.read` holder: who closed it, why and what it holds stay null."""

    def to_representation(self, instance: Center) -> dict[str, Any]:
        data = dict(super().to_representation(instance))
        return {**data, **dict.fromkeys(CENTER_ADMIN_ONLY_FIELDS)}


class CenterCreateSerializer(serializers.Serializer[Any]):
    code = serializers.CharField(max_length=50)
    name = serializers.CharField(max_length=200)


class CenterUpdateSerializer(serializers.Serializer[Any]):
    name = serializers.CharField(max_length=200)


class CenterDeactivateSerializer(serializers.Serializer[Any]):
    reason = serializers.CharField(min_length=CENTER_REASON_MIN_LENGTH, max_length=500)


class CenterListQuerySerializer(serializers.Serializer[Any]):
    include_inactive = serializers.BooleanField(required=False, default=False)


class CenterReadinessRowSerializer(serializers.Serializer[Any]):
    key = serializers.ChoiceField(
        choices=["open_shifts", "stock", "motorcycles", "active_quadrants", "people_only_here"]
    )
    count = serializers.IntegerField()
    is_blocking = serializers.BooleanField()
    permission = serializers.CharField()
    resolved_by_role = serializers.CharField()


class CenterReadinessSerializer(serializers.Serializer[Any]):
    rows = CenterReadinessRowSerializer(many=True)
    prepared_transfer_count = serializers.IntegerField()


class CenterMoveMotorcyclesSerializer(serializers.Serializer[Any]):
    destination_center = serializers.UUIDField()


class CenterMoveStockSerializer(serializers.Serializer[Any]):
    destination_location = serializers.UUIDField()


class CenterMoveResultSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField(required=False)
    code = serializers.CharField(required=False)
    location_id = serializers.UUIDField(required=False)
    location_code = serializers.CharField(required=False)
    transfer_code = serializers.CharField(required=False)
    line_count = serializers.IntegerField(required=False)
    status = serializers.ChoiceField(
        choices=["moved", "prepared", "already_prepared", "skipped", "failed"]
    )
    reason = serializers.CharField(required=False)


class CenterMoveResponseSerializer(serializers.Serializer[Any]):
    results = CenterMoveResultSerializer(many=True)


class OrganizationSettingsSerializer(MeOrganizationSerializer):
    revision = serializers.IntegerField()
    work_phone = serializers.CharField(allow_blank=True)
    emergency_phone = serializers.CharField(allow_blank=True)


class OrganizationUpdateSerializer(serializers.Serializer[Any]):
    expected_revision = serializers.IntegerField(min_value=1)
    name = serializers.CharField(max_length=200, required=False)
    timezone = serializers.CharField(max_length=64, validators=[validate_timezone], required=False)
    languages = serializers.ListField(child=LocaleField(), allow_empty=False, required=False)
    epi_week = serializers.ChoiceField(choices=["iso", "mmwr"], required=False)
    label_phone = serializers.CharField(max_length=40, allow_blank=True, required=False)
    support_contact = serializers.CharField(max_length=200, allow_blank=True, required=False)
    work_phone = serializers.CharField(
        max_length=16, allow_blank=True, required=False, validators=[validate_e164]
    )
    emergency_phone = serializers.CharField(
        max_length=16, allow_blank=True, required=False, validators=[validate_e164]
    )


class CurrencyChangeSerializer(serializers.Serializer[Any]):
    """A deliberate change: the code is checked against ISO 4217 by the service."""

    expected_revision = serializers.IntegerField(min_value=1)
    currency = serializers.RegexField(r"^[A-Z]{3}$")
    reason = serializers.CharField(
        min_length=CURRENCY_REASON_MIN_LENGTH, max_length=CURRENCY_REASON_MAX_LENGTH
    )


class ProfileSerializer(OrgScopedModelSerializer):
    permissions = serializers.ListField(
        source="permission_codes", child=serializers.CharField(), read_only=True
    )
    scope = MeScopeSerializer(read_only=True)

    class Meta:
        model = Profile
        fields = [
            "id",
            "slug",
            "label_es",
            "label_en",
            "permissions",
            "scope",
            "is_active",
            "revision",
        ]
        read_only_fields = fields


class ProfileCopySerializer(serializers.Serializer[Any]):
    copy_from = serializers.UUIDField()
    label_es = serializers.CharField(max_length=100, trim_whitespace=True)
    label_en = serializers.CharField(max_length=100, trim_whitespace=True)


class ProfilePermissionSerializer(serializers.Serializer[Any]):
    permissions = serializers.ListField(
        child=serializers.CharField(max_length=100, validators=[validate_permission_code])
    )
    scope = MeScopeSerializer()
    expected_revision = serializers.IntegerField(min_value=1)


class MembershipSerializer(OrgScopedModelSerializer):
    scope = MeScopeSerializer(read_only=True)
    user_display_name = AuthorNameField("user")

    class Meta:
        model = Membership
        fields = [
            "id",
            "user",
            "user_display_name",
            "profiles",
            "scope",
            "is_active",
            "revision",
            "created_at",
            "created_by",
        ]
        read_only_fields = fields


class MembershipChangeSerializer(serializers.Serializer[Any]):
    expected_revision = serializers.IntegerField(min_value=1)
    scope = MeScopeSerializer()
    profiles = serializers.ListField(child=serializers.UUIDField(), required=False)
    is_active = serializers.BooleanField(required=False)


class MembershipCreateSerializer(serializers.Serializer[Any]):
    user = serializers.UUIDField()
    profiles = serializers.ListField(child=serializers.UUIDField())
    scope = MeScopeSerializer()


class LogoUploadSerializer(serializers.Serializer[Any]):
    expected_revision = serializers.IntegerField(min_value=1)
    logo = serializers.FileField(max_length=100)
