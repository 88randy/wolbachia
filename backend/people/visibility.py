"""Per-item subject visibility (#460): which parts of their own records a person reads."""

from collections.abc import Iterable
from dataclasses import dataclass
from uuid import UUID

from people.models import SubjectVisibilityVersion

TRAINING = "training"
EVALUATION_RUBRIC = "evaluation_rubric"
LEVELS = ("full", "outcome_only", "selected")
PARTS: dict[str, tuple[str, ...]] = {
    TRAINING: ("validity", "course_name", "state", "evidence_summary"),
    EVALUATION_RUBRIC: (
        "outcome",
        "score",
        "section_scores",
        "critical_responses",
        "observations",
        "evaluator",
        "history",
    ),
}
# What every level shows: enough for the person to know the record exists and its result.
OUTCOME_PARTS: dict[str, frozenset[str]] = {
    TRAINING: frozenset({"course_name", "state"}),
    EVALUATION_RUBRIC: frozenset({"outcome"}),
}
# [ASSUMPTION] Default with no published version: the most conservative level that still shows
# the record exists (owner may change it per item from W50/W51).
DEFAULT_LEVEL = "outcome_only"


@dataclass(frozen=True)
class Visibility:
    level: str
    parts: tuple[str, ...]
    revision: int

    def allowed(self, kind: str) -> frozenset[str]:
        if self.level == "full":
            return frozenset(PARTS[kind])
        if self.level == "selected":
            return OUTCOME_PARTS[kind] | frozenset(self.parts)
        return OUTCOME_PARTS[kind]


DEFAULT = Visibility(DEFAULT_LEVEL, (), 0)


def current_visibility(
    organization_id: UUID, kind: str, item_ids: Iterable[UUID]
) -> dict[UUID, Visibility]:
    """Latest version per item; items without one are absent (callers use DEFAULT)."""
    rows = (
        SubjectVisibilityVersion.objects.filter(
            organization_id=organization_id, item_kind=kind, item_id__in=set(item_ids)
        )
        .order_by("item_id", "-revision")
        .distinct("item_id")
    )
    return {row.item_id: Visibility(row.level, tuple(row.parts), row.revision) for row in rows}
