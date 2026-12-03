"""Read-time calculation: raw immutable counts + named protocol + adoption + bands in force."""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, time
from typing import Any
from zoneinfo import ZoneInfo

from lab.larval.models import LarvalSurvey
from lab.larval.protocols import BANDED_METRICS, METRICS, evaluate
from lab.larval.services import ModuleState
from organizations.models import Organization
from rules.models import BandVersion

BandIndex = dict[str, list[BandVersion]]


@dataclass(frozen=True)
class ResultContext:
    """Everything shared by the rows of one response, loaded once."""

    state: ModuleState
    bands: BandIndex
    zone: ZoneInfo


def band_index(organization: Organization) -> BandIndex:
    """One query for the organization's whole band history, newest effective first."""
    index: BandIndex = defaultdict(list)
    versions = BandVersion.objects.for_org(organization).filter(metric__in=BANDED_METRICS)
    for version in versions.order_by("metric", "-effective_from", "-revision"):
        index[version.metric].append(version)
    return index


def _band(versions: list[BandVersion], value: float | None, instant: datetime) -> dict[str, Any]:
    """The band policy at the survey's local closing instant; none configured stays neutral."""
    if value is None:
        return {"status": "not_applicable", "code": None, "protocol": None}
    in_force = next((v for v in versions if v.effective_from <= instant), None)
    if in_force is None or not in_force.bounds:
        return {"status": "unconfigured", "code": None, "protocol": None}
    for band in in_force.bounds:
        if band["lower"] <= value and (band["upper"] is None or value < band["upper"]):
            return {"status": "classified", "code": band["code"], "protocol": in_force.protocol}
    return {"status": "unconfigured", "code": None, "protocol": None}


def survey_results(survey: LarvalSurvey, context: ResultContext) -> list[dict[str, Any]]:
    instant = datetime.combine(survey.surveyed_on, time.max, tzinfo=context.zone)
    results = []
    for metric in METRICS:
        numerator = getattr(survey, metric.numerator)
        denominator = getattr(survey, metric.denominator)
        adopted = metric.code in context.state.adopted_metrics
        value = evaluate(numerator, denominator) if adopted else None
        reason = (
            "protocol_not_verified"
            if not adopted
            else ("zero_denominator" if denominator == 0 else None)
        )
        number = None if value is None else float(value)
        results.append(
            {
                "metric": metric.code,
                "numerator": numerator,
                "denominator": denominator,
                "value": number,
                "unit": metric.unit,
                "protocol": survey.protocol,
                "reason": reason,
                "band": _band(context.bands.get(metric.code, []), number, instant),
            }
        )
    return results


def survey_projection(survey: LarvalSurvey, context: ResultContext) -> dict[str, Any]:
    return {
        "id": survey.pk,
        "code": survey.code,
        "center_id": survey.center_id,
        "quadrant_id": survey.quadrant_id,
        "surveyed_on": survey.surveyed_on,
        "species": survey.species,
        "protocol": survey.protocol,
        "houses_inspected": survey.houses_inspected,
        "houses_positive": survey.houses_positive,
        "containers_inspected": survey.containers_inspected,
        "containers_positive": survey.containers_positive,
        "total_pupae": survey.total_pupae,
        "houses_positive_pupae": survey.houses_positive_pupae,
        "created_at": survey.created_at,
        "created_by": survey.created_by_id,
        "is_voided": hasattr(survey, "void"),
        "void_reason": survey.void.reason if hasattr(survey, "void") else None,
        "calculations": survey_results(survey, context),
    }


def projections(
    surveys: Iterable[LarvalSurvey], organization: Organization, state: ModuleState
) -> list[dict[str, Any]]:
    context = ResultContext(state, band_index(organization), ZoneInfo(organization.timezone))
    return [survey_projection(row, context) for row in surveys]
