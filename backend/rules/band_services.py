"""Append entomology configuration without supplying biological defaults."""

from dataclasses import dataclass
from datetime import date
from math import isfinite
from typing import Any

from django.db.models import Max
from django.utils import timezone

from accounts.models import User
from core.exceptions import FieldValidationError
from organizations.models import Organization
from organizations.services import lock_organization_configuration
from rules.models import BandVersion
from rules.services import resolve_effective_from

BAND_CODES = ("low", "moderate", "high")


def validate_band_bounds(bounds: list[dict[str, Any]]) -> None:
    """Require a complete ordered partition of nonnegative values, or withdrawal."""
    expected_lower: float | None = 0
    if len(bounds) > len(BAND_CODES):
        raise FieldValidationError("bounds", "invalid_band_bounds")
    seen: set[str] = set()
    for index, band in enumerate(bounds):
        lower, upper, code = band["lower"], band["upper"], band["code"]
        if not isfinite(lower) or (upper is not None and not isfinite(upper)):
            raise FieldValidationError("bounds", "invalid_band_bounds")
        is_last = index == len(bounds) - 1
        if code in seen or lower != expected_lower or (upper is None) != is_last:
            raise FieldValidationError("bounds", "invalid_band_bounds")
        if upper is not None and upper <= lower:
            raise FieldValidationError("bounds", "invalid_band_bounds")
        seen.add(code)
        expected_lower = upper


@dataclass(frozen=True)
class BandVersionSpec:
    metric: str
    protocol: str
    bounds: list[dict[str, Any]]
    effective_date: date


def create_band_version(
    organization: Organization, spec: BandVersionSpec, user: User
) -> BandVersion:
    """Serialize corrections on the organization; never rewrite prior versions."""
    validate_band_bounds(spec.bounds)
    with lock_organization_configuration(organization.pk) as locked:
        effective_from = resolve_effective_from(
            spec.effective_date, locked.timezone, timezone.now()
        )
        return BandVersion.objects.create(
            organization=locked,
            created_by=user,
            metric=spec.metric,
            revision=(
                BandVersion.objects.filter(organization=locked, metric=spec.metric).aggregate(
                    latest=Max("revision")
                )["latest"]
                or 0
            )
            + 1,
            protocol=spec.protocol,
            bounds=spec.bounds,
            effective_from=effective_from,
            effective_date=spec.effective_date,
        )
