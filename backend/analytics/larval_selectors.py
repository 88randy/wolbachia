"""Larval figures (#457): sums of live raw counts, evaluated once with the named protocol.

A figure is `100 * sum(numerator) / sum(denominator)` over the non-voided surveys of the window
(never an average of per-survey indices). Bands never classify aggregates [ASSUMPTION].
"""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from django.db.models import Count, Sum

from analytics.filters import DashboardFilters, apply_area, scoped, validate_scope_filters
from analytics.prevalence_selectors import periods
from core.time import epi_week_label, epi_week_start
from lab.larval.models import COUNT_FIELDS, LarvalSurvey
from lab.larval.permissions import LARVAL_SURVEY_READ
from lab.larval.protocols import METRICS, PROTOCOL_CODE, evaluate
from lab.larval.services import module_state
from organizations.models import Membership
from organizations.services import effective_scope


@dataclass(frozen=True)
class Window:
    filters: DashboardFilters
    surveys: int
    adopted: tuple[str, ...]
    partial: bool
    now: datetime


def _links(filters: DashboardFilters) -> dict[str, str]:
    return {
        "date_from": filters.date_from.isoformat(),
        "date_to": filters.date_to.isoformat(),
        **({"center": str(filters.center)} if filters.center else {}),
        **({"quadrant": str(filters.quadrant)} if filters.quadrant else {}),
    }


def _figures(sums: dict[str, int], window: Window) -> dict[str, dict[str, Any]]:
    figures = {}
    for metric in METRICS:
        numerator, denominator = sums[metric.numerator], sums[metric.denominator]
        adopted = metric.code in window.adopted
        value = evaluate(numerator, denominator) if adopted else None
        reason = None
        if not adopted:
            reason = "protocol_not_verified"
        elif denominator == 0:
            reason = "zero_denominator"
        figures[metric.code] = {
            "value": None if value is None else float(value),
            "unit": metric.unit,
            "numerator": numerator,
            "denominator": denominator,
            "n": window.surveys,
            "reason": reason,
            "protocol": PROTOCOL_CODE,
            "partial": window.partial,
            "cutoff": window.now,
            "link_filters": _links(window.filters),
        }
    return figures


def larval_dashboard(
    member: Membership, filters: DashboardFilters, now: datetime
) -> dict[str, Any]:
    """Two reads (live sums by day, voided count); empty periods are unknown, never zero."""
    organization = member.organization
    effective = effective_scope(member)
    validate_scope_filters(member, effective, LARVAL_SURVEY_READ, filters)
    state = module_state(organization)
    window = apply_area(
        scoped(LarvalSurvey.objects.all(), member, effective, LARVAL_SURVEY_READ),
        filters,
        "center_id",
        "quadrant_id",
    ).filter(surveyed_on__gte=filters.date_from, surveyed_on__lte=filters.date_to)
    rows = (
        window.filter(void__isnull=True)
        .order_by()
        .values("surveyed_on")
        .annotate(surveys=Count("pk"), **{name: Sum(name) for name in COUNT_FIELDS})
    )
    today = now.astimezone(ZoneInfo(organization.timezone)).date()
    zero = dict.fromkeys(COUNT_FIELDS, 0)
    totals = dict(zero)
    buckets: dict[date, dict[str, int]] = defaultdict(lambda: dict(zero))
    counts: dict[date, int] = defaultdict(int)
    weekly = filters.granularity == "week"
    for row in rows:
        day: date = row["surveyed_on"]
        key = epi_week_start(day, organization.epi_week) if weekly else day
        counts[key] += row["surveys"]
        for name in COUNT_FIELDS:
            totals[name] += row[name]
            buckets[key][name] += row[name]
    series = []
    for period, span in periods(filters, organization.epi_week):
        partial = span.date_to >= today or (
            weekly and (span.date_from != period or (span.date_to - period).days != 6)
        )
        series.append(
            {
                "period": period,
                **({"epi_week": epi_week_label(period, organization.epi_week)} if weekly else {}),
                "surveys": counts[period],
                "figures": _figures(
                    buckets[period],
                    Window(span, counts[period], state.adopted_metrics, partial, now),
                ),
            }
        )
    surveys = sum(counts.values())
    overall = Window(filters, surveys, state.adopted_metrics, filters.date_to >= today, now)
    return {
        "cutoff": now,
        "filters": filters.echo(),
        "module": {"enabled": state.enabled, "adopted_metrics": list(state.adopted_metrics)},
        "surveys": surveys,
        "voided": window.filter(void__isnull=False).count(),
        "figures": _figures(totals, overall),
        "series": series,
    }
