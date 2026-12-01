"""Resolve the same immutable organization band history for every consumer."""

from datetime import datetime

from django.db.models import QuerySet

from organizations.models import Organization
from rules.models import BandVersion


def band_versions_in_force(organization: Organization, at: datetime) -> QuerySet[BandVersion]:
    """One latest version per metric, including empty withdrawals, in one query."""
    return (
        BandVersion.objects.for_org(organization)
        .filter(effective_from__lte=at)
        .order_by("metric", "-effective_from", "-revision")
        .distinct("metric")
    )
