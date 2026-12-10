"""Defaults of a new organization: permission codes, catalogs and rule parameters.

Catalog and rule definitions live in their seed modules. Runtime profile orchestration
uses local audit-service imports to avoid a module-initialization cycle.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field

from django.db import transaction

from accounts.permissions import (
    ADMIN_AUTH_PERMISSION_CODES,
    ADMIN_PERSONNEL_PERMISSION_CODES,
    USER_LOOKUP,
    USER_OPERATIONAL_READ,
)
from analytics import permissions as analytics_permissions
from catalogs.permissions import (
    CATALOG_ITEM_ACTIVATE,
    CATALOG_ITEM_CREATE,
    CATALOG_ITEM_DEACTIVATE,
    CATALOG_ITEM_UPDATE,
    CATALOG_READ,
)
from catalogs.seeds import missing_catalog_slugs, seed_default_catalogs
from discovery.permissions import HOME_READ
from field_sync.permissions import FIELD_BOOTSTRAP, FIELD_EVENT_SYNC
from fleet.permissions import MOTORCYCLE_SERVICE_CLEAR
from geography.permissions import (
    GEOGRAPHY_WRITE_CODES,
    INTERVENTION_CREATE,
    INTERVENTION_READ,
    MAP_EXTRACT_MANAGE,
    QUADRANT_CLOSE,
    QUADRANT_LOOKUP,
    QUADRANT_READ,
)
from incidents.permissions import (
    INCIDENT_CLOSE,
    INCIDENT_CREATE,
    INCIDENT_READ,
    INCIDENT_REASSIGN,
    MANAGEMENT_CODES,
)
from inventory.allocations.permissions import ADMIN_CODES as SUPPLY_ADMIN_CODES
from inventory.allocations.permissions import ALLOCATE, BAG_DISPOSE, RECONCILE, WRITE_OFF
from inventory.allocations.permissions import COURIER_CODES as SUPPLY_COURIER_CODES
from inventory.permissions import ADMIN_CODES as INVENTORY_ADMIN_CODES
from inventory.permissions import ENTOMOLOGIST_CODES as INVENTORY_ENTOMOLOGIST_CODES
from inventory.permissions import SUPERVISOR_CODES as INVENTORY_SUPERVISOR_CODES
from inventory.permissions import WAREHOUSE_CODES as INVENTORY_WAREHOUSE_CODES
from inventory.transfers.permissions import ADMIN_CODES as TRANSFER_ADMIN_CODES
from inventory.transfers.permissions import SUPERVISOR_CODES as TRANSFER_SUPERVISOR_CODES
from inventory.transfers.permissions import WAREHOUSE_CODES as TRANSFER_WAREHOUSE_CODES
from lab.pcr.permissions import CODES as PCR_CODES
from lab.permissions import ADMIN_CODES as LAB_ADMIN_CODES
from lab.permissions import COUNT_READ, COUNT_VOID, COUNT_VOID_ANY
from lab.permissions import ENTOMOLOGIST_CODES as LAB_ENTOMOLOGIST_CODES
from notifications.permissions import INTERNAL_CODES as NOTIFICATION_CODES
from organizations.models import Organization, Profile
from ovitraps.permissions import (
    OVITRAP_REMOVAL_RESOLVE,
    READ_CODES,
    READING_READ,
    READING_VOID,
    RELOCATION_DECIDE,
)
from people.permissions import ADMIN_CODES as PEOPLE_ADMIN_CODES
from people.permissions import TRAINING_READ
from privacy.permissions import ADMIN_CODES as PRIVACY_ADMIN_CODES
from privacy.permissions import REGULATORY_CODES as PRIVACY_REGULATORY_CODES
from public_counting.permissions import ADMIN_CODES as PUBLIC_COUNTING_ADMIN_CODES
from public_counting.permissions import ENTOMOLOGIST_CODES as PUBLIC_COUNTING_ENTOMOLOGIST_CODES
from releases.permissions import PERMIT_MANAGE, PERMIT_SUSPEND, RELEASE_READ
from reporting.permissions import ADMIN_CODES as LABEL_ADMIN_CODES
from reviews.permissions import REVIEW_ITEM_DECIDE, REVIEW_ITEM_READ
from rules.permissions import (
    ENTOMOLOGY_BAND_VERSION_CREATE,
    ENTOMOLOGY_BAND_VERSION_READ,
    RULE_PARAMETER_READ,
    RULE_PARAMETER_VERSION_CREATE,
    RULE_PARAMETER_VERSION_READ,
    RULE_PARAMETER_VERSION_VOID,
)
from rules.seeds import missing_parameter_keys, seed_default_rule_parameters
from scheduling.permissions import RISK_IMPORT_APPLY, SCHEDULE_MANAGE, SCHEDULE_READ
from shifts.permissions import (
    MOTORCYCLE_MANAGE,
    MOTORCYCLE_READ,
    MOTORCYCLE_UNBLOCK,
    SHIFT_READ,
    SHIFT_VALIDATE,
)
from tracks.permissions import COURIER_TRACK_READ
from uploads.limits import FIELD_UPLOAD

# Codes granted by default. Every internal profile reads the catalogs and the current rule values
# (the field snapshots need them); only admin edits them and reads the version history.
READ_ONLY_CODES = (
    CATALOG_READ,
    RULE_PARAMETER_READ,
    "organization.read",
    "center.read",
    *NOTIFICATION_CODES,
)
# W38 (UIEB shipments) belongs to the entomologist, W41 (material requests) to the warehouse.
SHIPMENT_WRITE_CODES = ("shipment.create", "shipment.void")
MATERIAL_REQUEST_WRITE_CODES = (
    "material_request.create",
    "material_request.notify",
    "material_request.deliver",
    "material_request.void",
)
ADMIN_CODES = (
    ENTOMOLOGY_BAND_VERSION_READ,
    ENTOMOLOGY_BAND_VERSION_CREATE,
    *LABEL_ADMIN_CODES,
    HOME_READ,
    # An admin delegates every profile: the narrow lookups must be held to be handed out.
    USER_LOOKUP,
    QUADRANT_LOOKUP,
    *PRIVACY_ADMIN_CODES,
    *analytics_permissions.ADMIN_CODES,
    *ADMIN_PERSONNEL_PERMISSION_CODES,
    *NOTIFICATION_CODES,
    PERMIT_MANAGE,
    PERMIT_SUSPEND,
    RELEASE_READ,
    *PEOPLE_ADMIN_CODES,
    "community_activity.read",
    "community_activity.create",
    "community_activity.void",
    *SUPPLY_ADMIN_CODES,
    *LAB_ADMIN_CODES,
    *PUBLIC_COUNTING_ADMIN_CODES,
    "shipment.read",
    "material_request.read",
    *SHIPMENT_WRITE_CODES,
    *MATERIAL_REQUEST_WRITE_CODES,
    *PCR_CODES,
    *TRANSFER_ADMIN_CODES,
    RELOCATION_DECIDE,
    QUADRANT_CLOSE,
    MAP_EXTRACT_MANAGE,
    INTERVENTION_READ,
    INTERVENTION_CREATE,
    *INVENTORY_ADMIN_CODES,
    *MANAGEMENT_CODES,
    OVITRAP_REMOVAL_RESOLVE,
    READING_VOID,
    FIELD_UPLOAD,
    SCHEDULE_READ,
    SCHEDULE_MANAGE,
    RISK_IMPORT_APPLY,
    *READ_CODES,
    *GEOGRAPHY_WRITE_CODES,
    FIELD_EVENT_SYNC,
    FIELD_BOOTSTRAP,
    "portal.read",
    "organization.read",
    "organization.update",
    "role.read",
    "role.update",
    "center.read",
    "center.create",
    "center.update",
    "center.deactivate",
    CATALOG_READ,
    CATALOG_ITEM_CREATE,
    CATALOG_ITEM_UPDATE,
    CATALOG_ITEM_DEACTIVATE,
    CATALOG_ITEM_ACTIVATE,
    RULE_PARAMETER_READ,
    RULE_PARAMETER_VERSION_READ,
    RULE_PARAMETER_VERSION_CREATE,
    RULE_PARAMETER_VERSION_VOID,
    *ADMIN_AUTH_PERMISSION_CODES,  # device and session administration (#4)
    REVIEW_ITEM_READ,
    REVIEW_ITEM_DECIDE,
    SHIFT_VALIDATE,
    SHIFT_READ,
    MOTORCYCLE_READ,
    MOTORCYCLE_MANAGE,
    MOTORCYCLE_UNBLOCK,
    MOTORCYCLE_SERVICE_CLEAR,
    COURIER_TRACK_READ,
)
COURIER_CODES = (
    "sample.collect",
    "sample.void",
    "community_activity.read",
    "community_activity.create",
    *SUPPLY_COURIER_CODES,
    INCIDENT_READ,
    INCIDENT_CREATE,
    FIELD_UPLOAD,
    *READ_ONLY_CODES,
    FIELD_EVENT_SYNC,
    FIELD_BOOTSTRAP,
    MOTORCYCLE_READ,
)  # the phone syncs (#5)
# Supervisors read the review items (#5) and the shifts (#68).
SUPERVISOR_CODES = (
    HOME_READ,
    *analytics_permissions.SUPERVISOR_CODES,
    USER_OPERATIONAL_READ,
    RELEASE_READ,
    TRAINING_READ,
    "community_activity.read",
    "community_activity.void",
    RECONCILE,
    COUNT_READ,  # W35 history
    COUNT_VOID,
    COUNT_VOID_ANY,
    *TRANSFER_SUPERVISOR_CODES,
    RELOCATION_DECIDE,
    QUADRANT_CLOSE,
    INTERVENTION_READ,
    INTERVENTION_CREATE,
    *INVENTORY_SUPERVISOR_CODES,
    INCIDENT_READ,
    INCIDENT_CREATE,
    INCIDENT_CLOSE,
    INCIDENT_REASSIGN,
    OVITRAP_REMOVAL_RESOLVE,
    READING_VOID,
    FIELD_UPLOAD,
    SCHEDULE_READ,
    SCHEDULE_MANAGE,
    *READ_CODES,
    QUADRANT_READ,
    *READ_ONLY_CODES,
    REVIEW_ITEM_READ,
    REVIEW_ITEM_DECIDE,
    SHIFT_VALIDATE,
    SHIFT_READ,
    MOTORCYCLE_READ,
    MOTORCYCLE_UNBLOCK,
    MOTORCYCLE_SERVICE_CLEAR,
    COURIER_TRACK_READ,
)
# Keys are the slugs of `organizations.services.DEFAULT_PROFILE_SEEDS`.
DEFAULT_PROFILE_PERMISSIONS: Mapping[str, tuple[str, ...]] = {
    "courier": COURIER_CODES,
    "supervisor": SUPERVISOR_CODES,
    "entomologist": (
        HOME_READ,
        *analytics_permissions.ENTOMOLOGIST_CODES,
        BAG_DISPOSE,
        *LAB_ENTOMOLOGIST_CODES,
        *PUBLIC_COUNTING_ENTOMOLOGIST_CODES,
        *PCR_CODES,
        FIELD_UPLOAD,
        INTERVENTION_READ,
        INTERVENTION_CREATE,
        *READ_ONLY_CODES,
        *INVENTORY_ENTOMOLOGIST_CODES,
        # Lab screens W37, W38 and W41: paddle list, UIEB shipments, material requests.
        "egg_paddle.reuse",
        "shipment.read",
        *SHIPMENT_WRITE_CODES,
        "material_request.read",
        READING_READ,
        SCHEDULE_READ,
        RISK_IMPORT_APPLY,
        # Quadrant codes and courier names in lab results, the plan and dashboard filters:
        # names only, never sampling points, contact data or devices (least privilege).
        QUADRANT_LOOKUP,
        USER_LOOKUP,
    ),
    "community_promoter": (
        *READ_ONLY_CODES,
        "community_activity.read",
        "community_activity.create",
    ),
    "admin": ADMIN_CODES,
    "coordinator": (
        HOME_READ,
        *analytics_permissions.COORDINATOR_CODES,
        *PCR_CODES,
        USER_OPERATIONAL_READ,
        RELEASE_READ,
        TRAINING_READ,
        "review_item.read",
        "community_activity.read",
        "community_activity.void",
        *READ_ONLY_CODES,
        *GEOGRAPHY_WRITE_CODES,
        *READ_CODES,
        FIELD_UPLOAD,
        INCIDENT_READ,
        INCIDENT_CREATE,
        INCIDENT_CLOSE,
        INCIDENT_REASSIGN,
        COURIER_TRACK_READ,  # W28 courier positions (#370)
        # W33 quadrant closure, scoped like the supervisor (#431 decision 6).
        QUADRANT_CLOSE,
        OVITRAP_REMOVAL_RESOLVE,
        SCHEDULE_READ,
        SCHEDULE_MANAGE,
    ),
    "warehouse": (
        HOME_READ,
        USER_OPERATIONAL_READ,  # pick the courier to hand material to
        ALLOCATE,
        RECONCILE,
        WRITE_OFF,
        *READ_ONLY_CODES,
        *INVENTORY_WAREHOUSE_CODES,
        *TRANSFER_WAREHOUSE_CODES,
        "lot.label",  # label received lots and scan to confirm them (#454)
        *MATERIAL_REQUEST_WRITE_CODES,
        FIELD_UPLOAD,
    ),
    "regulatory": (
        *READ_ONLY_CODES,
        PERMIT_MANAGE,
        PERMIT_SUSPEND,
        QUADRANT_LOOKUP,  # the permit dialog picks quadrants (codes and outlines only)
        RELEASE_READ,
        *PRIVACY_REGULATORY_CODES,
    ),
    "government": ("portal.read",),
}
# Codes a past default granted too broadly, withdrawn by the seed. Only where the seed itself
# granted them (still recorded in `seeded_permission_codes`): a code an admin granted by hand
# after the withdrawal is never touched again.
WITHDRAWN_DEFAULT_PERMISSIONS: Mapping[str, tuple[str, ...]] = {
    "entomologist": (QUADRANT_READ, USER_OPERATIONAL_READ),
    "regulatory": (QUADRANT_READ,),
}


@dataclass(frozen=True)
class PermissionSeedPlan:
    """What the permission seed would do: codes to add per profile slug, and profiles it skips.

    A profile is skipped when it was not created by the seed (an admin made or renamed it): its
    codes are the admin's to set.
    """

    grants: Mapping[str, tuple[str, ...]]
    skipped: tuple[str, ...]
    withdrawals: Mapping[str, tuple[str, ...]] = field(default_factory=dict)


@dataclass(frozen=True)
class DefaultsPlan:
    permissions: PermissionSeedPlan
    missing_catalogs: tuple[str, ...]
    missing_parameters: tuple[str, ...]
    missing_profiles: tuple[str, ...] = ()


def _seedable_profiles(organization: Organization) -> list[Profile]:
    return list(
        Profile.objects.filter(
            organization=organization, slug__in=DEFAULT_PROFILE_PERMISSIONS
        ).order_by("slug")
    )


def _new_codes(profile: Profile) -> tuple[str, ...]:
    """Default codes never seeded into this profile before."""
    seeded = set(profile.seeded_permission_codes)
    return tuple(code for code in DEFAULT_PROFILE_PERMISSIONS[profile.slug] if code not in seeded)


def _withdrawn_codes(profile: Profile) -> tuple[str, ...]:
    """Withdrawn defaults the seed granted to this profile and that are no longer defaults."""
    seeded = set(profile.seeded_permission_codes)
    current = set(DEFAULT_PROFILE_PERMISSIONS[profile.slug])
    return tuple(
        code
        for code in WITHDRAWN_DEFAULT_PERMISSIONS.get(profile.slug, ())
        if code in seeded and code not in current
    )


def plan_default_permission_codes(organization: Organization) -> PermissionSeedPlan:
    """Read-only: the codes `seed_default_permission_codes` would add and withdraw."""
    grants: dict[str, tuple[str, ...]] = {}
    withdrawals: dict[str, tuple[str, ...]] = {}
    skipped = []
    for profile in _seedable_profiles(organization):
        if not profile.created_by_seed:
            skipped.append(profile.slug)
            continue
        if codes := _new_codes(profile):
            grants[profile.slug] = codes
        if withdrawn := _withdrawn_codes(profile):
            withdrawals[profile.slug] = withdrawn
    return PermissionSeedPlan(grants=grants, skipped=tuple(skipped), withdrawals=withdrawals)


def seed_default_permission_codes(organization: Organization) -> PermissionSeedPlan:
    """Add default permission codes to the profiles the seed created (writes Profile).

    Each code is granted once and recorded in `seeded_permission_codes`, so running it again
    never re-grants a code an admin revoked. It removes only the `WITHDRAWN_DEFAULT_PERMISSIONS`
    the seed itself granted. Returns what it did.

    Every profile is read with `select_for_update()` and the codes to add are computed from that
    locked row, never from an earlier read: a concurrent run or an admin edit that committed in
    between is seen, so a revoked code is not granted again.
    """
    grants: dict[str, tuple[str, ...]] = {}
    withdrawals: dict[str, tuple[str, ...]] = {}
    skipped = []
    with transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=organization.pk)
        locked = (
            Profile.objects.select_for_update()
            .filter(organization=organization, slug__in=DEFAULT_PROFILE_PERMISSIONS)
            .order_by("slug")
        )
        for profile in locked:
            if not profile.created_by_seed:
                skipped.append(profile.slug)
                continue
            codes, withdrawn = _new_codes(profile), _withdrawn_codes(profile)
            if not codes and not withdrawn:
                continue
            from organizations.services import (
                _append_revision,
                _ensure_original_revision,
                _profile_snapshot,
            )

            _ensure_original_revision(profile, "role", _profile_snapshot(profile))
            profile.permission_codes = sorted(
                {*profile.permission_codes, *codes}.difference(withdrawn)
            )
            profile.seeded_permission_codes = sorted(
                {*profile.seeded_permission_codes, *codes}.difference(withdrawn)
            )
            profile.revision += 1
            profile.save(update_fields=["permission_codes", "seeded_permission_codes", "revision"])
            _append_revision(profile, "role", _profile_snapshot(profile), None)
            if codes:
                grants[profile.slug] = codes
            if withdrawn:
                withdrawals[profile.slug] = withdrawn
    return PermissionSeedPlan(grants=grants, skipped=tuple(skipped), withdrawals=withdrawals)


def plan_organization_defaults(organization: Organization) -> DefaultsPlan:
    """Read-only: what `seed_organization_defaults` would add."""
    return DefaultsPlan(
        permissions=plan_default_permission_codes(organization),
        missing_catalogs=tuple(missing_catalog_slugs(organization)),
        missing_parameters=tuple(missing_parameter_keys(organization)),
        missing_profiles=_missing_profile_slugs(organization),
    )


def _missing_profile_slugs(organization: Organization) -> tuple[str, ...]:
    existing = set(Profile.objects.filter(organization=organization).values_list("slug", flat=True))
    return tuple(slug for slug in DEFAULT_PROFILE_PERMISSIONS if slug not in existing)


def seed_organization_defaults(organization: Organization) -> DefaultsPlan:
    """Seed permission codes, catalogs and rule parameters (writes several tables). Safe to rerun.

    Returns the plan it applied. Also the way to bring an organization created before these
    defaults existed up to date (`manage.py seed_organization_defaults --apply`).
    """
    from geography.map_extracts import ensure_bundled_extract
    from organizations.services import seed_default_profiles

    with transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=organization.pk)
        missing_profiles = _missing_profile_slugs(organization)
        seed_default_profiles(organization)
        missing_catalogs = tuple(missing_catalog_slugs(organization))
        missing_parameters = tuple(missing_parameter_keys(organization))
        permissions = seed_default_permission_codes(organization)
        seed_default_catalogs(organization)
        seed_default_rule_parameters(organization)
        ensure_bundled_extract(organization)
    return DefaultsPlan(permissions, missing_catalogs, missing_parameters, missing_profiles)
