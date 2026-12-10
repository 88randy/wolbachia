"""Portal configuration fixtures (#459): insert the next revision directly, as a migration would."""

from typing import Any

from privacy.models import PortalConfigurationVersion
from privacy.portal_config import PortalPolicy, latest_version, policy_of


def configuration(**changes: Any) -> dict[str, Any]:  # noqa: ANN401
    """A full write payload: today's defaults (k=10, open QA excluded, all time, no downloads)."""
    return {
        "enabled": True,
        "indicators": [],
        "suppression_mode": "threshold",
        "min_cell": 10,
        "exclude_open_blind_counts": True,
        "totals_period": "all_time",
        "totals_weeks": None,
        "totals_from": None,
        "totals_to": None,
        "trends_weeks": None,
        "coverage_period": "all_time",
        "coverage_weeks": None,
        "coverage_from": None,
        "coverage_to": None,
        "downloads": [],
        "show_everything_ack": False,
    } | changes


def configure_portal(organization: Any, **changes: Any) -> PortalPolicy:  # noqa: ANN401
    latest = latest_version(organization)
    row = PortalConfigurationVersion.objects.create(
        organization=organization,
        revision=(latest.revision if latest else 0) + 1,
        **configuration(**changes),
    )
    return policy_of(row)
