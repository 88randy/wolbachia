"""A member's own certificates and evaluations, projected by subject visibility (#460).

The subject is always the caller: nothing here accepts another person's identifier. Office reads
(`training.read` / `evaluation.read`) stay in `selectors` and are unchanged.
"""

from collections import defaultdict
from datetime import datetime
from typing import Any, cast
from uuid import UUID

from django.db.models import QuerySet

from core.author_names import resolve_author_names
from people.models import Certification, Evaluation, EvaluationAttempt
from people.selectors import certification_reads, evaluation_reads, read_attempts
from people.visibility import DEFAULT, EVALUATION_RUBRIC, TRAINING, current_visibility


def own_certifications(organization_id: UUID, user_id: UUID) -> QuerySet[Certification]:
    rows = cast(
        QuerySet[Certification],
        Certification.objects.filter(organization_id=organization_id, subject_id=user_id),
    )
    return certification_reads(rows).select_related("center", "quadrant")


def own_evaluations(organization_id: UUID, user_id: UUID) -> QuerySet[Evaluation]:
    rows = cast(
        QuerySet[Evaluation],
        Evaluation.objects.filter(organization_id=organization_id, subject_id=user_id),
    )
    return evaluation_reads(rows).select_related("rubric_version__rubric", "center", "quadrant")


def _place(row: Certification | Evaluation) -> dict[str, Any]:
    quadrant = row.quadrant
    return {
        "center": {"id": row.center_id, "code": row.center.code, "name": row.center.name},
        "quadrant": None if quadrant is None else {"id": quadrant.pk, "code": quadrant.code},
    }


def _state(row: Certification, now: datetime) -> str:
    revoked_from = getattr(row, "_revoked_from", None)
    if revoked_from is not None and revoked_from <= now:
        return "revoked"
    if row.valid_to <= now:
        return "expired"
    if row.valid_from > now:
        return "future"
    return "valid"


def project_certifications(
    organization_id: UUID, rows: list[Certification], now: datetime
) -> list[dict[str, Any]]:
    settings = current_visibility(
        organization_id, TRAINING, (row.training_version.training_id for row in rows)
    )
    answer = []
    for row in rows:
        course = row.training_version.training
        allowed = settings.get(course.pk, DEFAULT).allowed(TRAINING)
        item: dict[str, Any] = {"id": row.pk, "course": {"code": course.code}, **_place(row)}
        if "course_name" in allowed:
            item["course"]["name"] = course.name
        if "state" in allowed:
            item["state"] = _state(row, now)
        if "validity" in allowed:
            item["valid_from"] = row.valid_from
            item["valid_to"] = row.valid_to
            item["revoked_from"] = getattr(row, "_revoked_from", None)
        if "evidence_summary" in allowed:
            item["evidence_count"] = len(row.evidence_ids)
        answer.append(item)
    return answer


def _history(evaluation_ids: list[UUID]) -> dict[UUID, list[dict[str, Any]]]:
    history: dict[UUID, list[dict[str, Any]]] = defaultdict(list)
    for attempt in EvaluationAttempt.objects.filter(evaluation_id__in=evaluation_ids).order_by(
        "revision", "id"
    ):
        history[attempt.evaluation_id].append(
            {
                "revision": attempt.revision,
                "observed_at": attempt.observed_at,
                "recorded_at": attempt.created_at,
                "outcome": attempt.outcome,
                "corrected": attempt.predecessor_id is not None,
                "reason_code": attempt.reason_code or None,
            }
        )
    return history


def project_evaluations(organization_id: UUID, rows: list[Evaluation]) -> list[dict[str, Any]]:
    settings = current_visibility(
        organization_id, EVALUATION_RUBRIC, (row.rubric_version.rubric_id for row in rows)
    )
    allowed = {
        row.pk: settings.get(row.rubric_version.rubric_id, DEFAULT).allowed(EVALUATION_RUBRIC)
        for row in rows
    }
    attempts = read_attempts(rows)
    names = resolve_author_names(
        organization_id,
        (
            attempts[row.pk].created_by_id
            for row in rows
            if row.pk in attempts and "evaluator" in allowed[row.pk]
        ),
    )
    history = _history([row.pk for row in rows if "history" in allowed[row.pk]])
    answer = []
    for row in rows:
        parts, attempt, rubric = allowed[row.pk], attempts.get(row.pk), row.rubric_version.rubric
        item: dict[str, Any] = {
            "id": row.pk,
            "rubric": {"code": rubric.code, "name": rubric.name},
            **_place(row),
            "observed_at": None if attempt is None else attempt.observed_at,
            "revision": row._read_revision,
            "voided": row._is_voided,
        }
        if attempt is not None:
            if "outcome" in parts:
                item["outcome"] = attempt.outcome
            if "score" in parts:
                item["score"] = None if attempt.score is None else str(attempt.score)
            if "section_scores" in parts:
                item["section_scores"] = attempt.section_scores
            if "critical_responses" in parts:
                item["critical_responses"] = attempt.critical_responses
            if "observations" in parts:
                item["observations"] = attempt.reason or None
            if "evaluator" in parts:
                item["evaluator_name"] = names.get(str(attempt.created_by_id))
        if "history" in parts:
            void = getattr(row, "void_record", None) if row._is_voided else None
            item["history"] = history.get(row.pk, [])
            item["void"] = (
                None
                if void is None
                else {"reason_code": void.reason_code, "recorded_at": void.created_at}
            )
        answer.append(item)
    return answer
