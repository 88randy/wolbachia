"""Current prevalence figures over the exact source-list population."""

from collections import defaultdict
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from django.db.models import Count
from django.db.models.functions import TruncDate

from analytics.charts import percent, wilson_interval
from analytics.filters import DashboardFilters
from core.time import epi_week_label, epi_week_start
from lab.samples.prevalence import PREVALENCE_STATUSES, VALID_STATUSES, prevalence_samples
from organizations.models import Membership
from uploads.access import UploadActor

EXCLUSION_STATUSES = tuple(status for status in PREVALENCE_STATUSES if status not in VALID_STATUSES)
INFORMATIONAL_TARGET_PERCENT = 80
TARGET_POLICY_VERSION = "OP10-v1"


def _source_filters(filters: DashboardFilters) -> dict[str, str]:
    return {
        "dashboard": "prevalence",
        "date_from": filters.date_from.isoformat(),
        "date_to": filters.date_to.isoformat(),
        **({"center": str(filters.center)} if filters.center else {}),
        **({"quadrant": str(filters.quadrant)} if filters.quadrant else {}),
    }


def _metric(counts: dict[str, int], filters: DashboardFilters, now: datetime) -> dict[str, Any]:
    positive = counts.get("positive", 0)
    tested = positive + counts.get("negative", 0)
    interval = wilson_interval(positive, tested)
    links = _source_filters(filters)
    return {
        "value": percent(positive, tested),
        "unit": "percent",
        "numerator": positive,
        "denominator": tested,
        "n": tested,
        "reason": "zero_denominator" if tested == 0 else None,
        "exclusions": {status: counts.get(status, 0) for status in EXCLUSION_STATUSES},
        "bands": [],
        "partial": filters.date_to >= now.date(),
        "cutoff": now,
        "link_filters": {**links, "cohort_status": "valid"},
        "numerator_link_filters": {**links, "cohort_status": "positive"},
        "confidence_interval": {
            "method": "wilson",
            "level": 0.95,
            "lower": None if interval is None else interval[0],
            "upper": None if interval is None else interval[1],
        },
        "internal_target": {
            "value": INFORMATIONAL_TARGET_PERCENT,
            "unit": "percent",
            "informational": True,
            "version": TARGET_POLICY_VERSION,
        },
    }


def _periods(filters: DashboardFilters, convention: str) -> list[tuple[date, DashboardFilters]]:
    is_weekly = filters.granularity == "week"
    first = epi_week_start(filters.date_from, convention) if is_weekly else filters.date_from
    span = timedelta(days=7 if is_weekly else 1)
    periods = []
    while first <= filters.date_to:
        last = first + timedelta(days=min(span.days - 1, (filters.date_to - first).days))
        periods.append(
            (
                first,
                replace(
                    filters,
                    date_from=max(first, filters.date_from),
                    date_to=last,
                ),
            )
        )
        if last == filters.date_to:
            break
        first += span
    return periods


def prevalence_dashboard(
    member: Membership, filters: DashboardFilters, now: datetime
) -> dict[str, Any]:
    """One grouped SQL read; empty periods remain unknown, never synthetic negatives."""
    organization = member.organization
    zone = ZoneInfo(organization.timezone)
    local_now = now.astimezone(zone)
    values = {**filters.echo(), "date_from": filters.date_from, "date_to": filters.date_to}
    samples = prevalence_samples(UploadActor(member.user, organization), values)
    rows = (
        samples.annotate(day=TruncDate("device_time", tzinfo=zone))
        .order_by()
        .values("day", "cohort_status")
        .annotate(total=Count("pk"))
    )
    totals: dict[str, int] = defaultdict(int)
    buckets: dict[date, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for row in rows:
        day = row["day"]
        period = (
            epi_week_start(day, organization.epi_week) if filters.granularity == "week" else day
        )
        totals[row["cohort_status"]] += row["total"]
        buckets[period][row["cohort_status"]] += row["total"]
    series = []
    for period, window in _periods(filters, organization.epi_week):
        metric = _metric(buckets[period], window, local_now)
        if filters.granularity == "week":
            metric = {
                **metric,
                "partial": metric["partial"]
                or window.date_from != period
                or (window.date_to - period).days != 6,
            }
        series.append(
            {
                "period": period,
                **(
                    {"epi_week": epi_week_label(period, organization.epi_week)}
                    if filters.granularity == "week"
                    else {}
                ),
                "metric": metric,
            }
        )
    return {
        "cutoff": now,
        "filters": filters.echo(),
        "metric": _metric(totals, filters, local_now),
        "series": series,
    }
