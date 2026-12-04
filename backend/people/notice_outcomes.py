"""Read-only notice outcome projection: no lock, write or transport I/O happens here."""

from typing import Any, cast
from uuid import UUID

from django.db.models import Exists, IntegerField, OuterRef, QuerySet, Subquery, Value
from django.db.models.functions import Coalesce

from organizations.models import Organization
from organizations.scope import EffectiveScope
from people.models import (
    EvaluationCompletion,
    EvaluationNoticePolicyVersion,
    TrainingNoticeCause,
    TrainingNoticeIntent,
    TrainingNoticePublication,
    TrainingNoticeRoute,
)
from people.notices import current_episode, episode_confirms_cause, episode_contexts
from people.permissions import EVALUATION_READ, PeopleContext, allows_contexts
from people.policy import StreakState

# "pending" is the absence of any observation; every other value is a retained publication status.
NOTICE_OUTCOMES = (
    "pending",
    *(key for key, _ in TrainingNoticePublication._meta.get_field("status").flatchoices),
)


def subject_causes(organization: Organization, subject_id: UUID) -> QuerySet[TrainingNoticeCause]:
    """Third-adverse causes with the latest observation, routing and intent in one query."""
    latest = TrainingNoticePublication.objects.filter(cause=OuterRef("pk")).order_by(
        "-attempt_number"
    )
    route = TrainingNoticeRoute.objects.filter(cause=OuterRef("pk")).order_by("-revision")
    rows = (
        TrainingNoticeCause.objects.filter(
            organization=organization,
            subject_id=subject_id,
            kind="third_adverse",
            completion__isnull=False,
            episode_start__isnull=False,
        )
        .select_related("episode_start", "completion__attempt__evaluation")
        .annotate(
            _status=Subquery(latest.values("status")[:1]),
            _last_observed_at=Subquery(latest.values("created_at")[:1]),
            _latest_assessment=Subquery(latest.values("assessment")[:1]),
            _latest_not_published=Subquery(latest.values("not_published")[:1]),
            _has_intent=Exists(TrainingNoticeIntent.objects.filter(cause=OuterRef("pk"))),
            _route_revision=Coalesce(
                Subquery(route.values("revision")[:1]), Value(0), output_field=IntegerField()
            ),
            _route_policy_ids=Subquery(route.values("policy_ids")[:1]),
        )
        .order_by("-created_at", "id")
    )
    return cast(QuerySet[TrainingNoticeCause], rows)


def _context(row: dict[str, Any]) -> PeopleContext:
    quadrant = row["quadrant_id"]
    return PeopleContext(UUID(row["center_id"]), None if quadrant is None else UUID(quadrant))


def _policy_ids(cause: TrainingNoticeCause) -> list[str]:
    identifiers = cause._route_policy_ids if cause._route_revision > 0 else cause.policy_ids
    return [str(value) for value in identifiers or []]


def _retained_policy_ids(
    organization: Organization, causes: list[TrainingNoticeCause]
) -> dict[UUID, set[str]]:
    """Every policy version any retained route or intent of a cause ever pinned.

    `route_revision` and `has_intent` summarize all of that history, so the reader must cover the
    contexts of all of it, not only of the latest route (R1).
    """
    pinned = {cause.pk: {*_policy_ids(cause)} for cause in causes}
    rows = {"cause__in": [cause.pk for cause in causes], "organization": organization}
    for cause_id, ids in TrainingNoticeRoute.objects.filter(**rows).values_list(
        "cause_id", "policy_ids"
    ):
        pinned[cause_id].update(str(value) for value in ids)
    for cause_id, ids, policy_id in TrainingNoticeIntent.objects.filter(**rows).values_list(
        "cause_id", "policy_ids", "policy_id"
    ):
        pinned[cause_id].update(str(value) for value in ids)
        if policy_id is not None:
            pinned[cause_id].add(str(policy_id))
    return pinned


def _policy_contexts(
    organization: Organization, pinned: dict[UUID, set[str]]
) -> dict[str, PeopleContext]:
    identifiers = set().union(*pinned.values())
    rows = EvaluationNoticePolicyVersion.objects.filter(
        organization=organization, pk__in=identifiers
    ).values_list("pk", "center_id", "quadrant_id")
    return {str(pk): PeopleContext(center, quadrant) for pk, center, quadrant in rows}


def _later_completions(
    organization: Organization, subject_id: UUID, causes: list[TrainingNoticeCause]
) -> list[tuple[int, PeopleContext]]:
    """Every completion (active or retired) from the earliest episode start on."""
    floor = min(cast(EvaluationCompletion, cause.episode_start).sequence for cause in causes)
    rows = EvaluationCompletion.objects.filter(
        organization=organization, subject_id=subject_id, sequence__gte=floor
    ).values_list("sequence", "attempt__evaluation__center_id", "attempt__evaluation__quadrant_id")
    return [(sequence, PeopleContext(center, quadrant)) for sequence, center, quadrant in rows]


def _fact_contexts(
    cause: TrainingNoticeCause,
    policy_contexts: list[PeopleContext],
    later: list[tuple[int, PeopleContext]],
) -> tuple[PeopleContext, ...]:
    """Contexts of every fact the row projects; the current episode state is handled apart."""
    evaluation = cast(EvaluationCompletion, cause.completion).attempt.evaluation
    contexts = {PeopleContext(evaluation.center_id, evaluation.quadrant_id)}
    contexts.update(_context(row) for row in cause.contexts)
    contexts.update(policy_contexts)
    if cause._latest_assessment is not None:
        contexts.update(_context(row) for row in cause._latest_assessment["contexts"])
    if cause._status == "superseded":
        # The stored frame does not keep the resetting fact, so the outcome inherits the
        # contexts of every completion since the episode began.
        start = cast(EvaluationCompletion, cause.episode_start).sequence
        contexts.update(context for sequence, context in later if sequence >= start)
    return tuple(sorted(contexts, key=lambda item: (str(item.center_id), str(item.quadrant_id))))


def _outcome(
    cause: TrainingNoticeCause, state: StreakState | None, contexts: tuple[PeopleContext, ...]
) -> dict[str, Any]:
    # The queryset excludes null parents; the DB constraint ties them to third_adverse.
    trigger = cast(EvaluationCompletion, cause.completion)
    start = cast(EvaluationCompletion, cause.episode_start)
    evaluation = trigger.attempt.evaluation
    return {
        "id": cause.pk,
        "subject_id": cause.subject_id,
        "created_at": cause.created_at,
        "is_current": None if state is None else True,
        "adverse_count": None if state is None else state.count,
        "episode_start_sequence": start.sequence,
        "trigger": {
            "completion_sequence": trigger.sequence,
            "attempt_id": trigger.attempt_id,
            "evaluation_id": evaluation.pk,
            "rubric_version_id": evaluation.rubric_version_id,
            "center_id": evaluation.center_id,
            "quadrant_id": evaluation.quadrant_id,
        },
        "contexts": [context.payload() for context in contexts],
        "policy_version_ids": _policy_ids(cause),
        "route_revision": cause._route_revision,
        "has_intent": cause._has_intent,
        "outcome": cause._status or "pending",
        "observed_at": cause._last_observed_at,
        "is_published": cause._latest_not_published is False,
    }


def authorized_notice_outcomes(
    organization: Organization, scope: EffectiveScope, subject_id: UUID
) -> list[dict[str, Any]]:
    """One evaluation.read grant must cover every context a row projects, or the row is absent.

    The current-episode fields (`is_current`, `adverse_count`) exist only on the current cause
    and only when a single grant also covers every completion of the episode: a pass or an extra
    adverse result in an invisible context must not be observable.

    shortcut: authorization runs in Python over one subject's causes (a handful per person) with
    the episode loaded once; move it into SQL if a subject can ever have hundreds of causes.
    """
    causes = list(subject_causes(organization, subject_id))
    if not causes:
        return []
    state, episode = current_episode(organization, subject_id)
    episode_vector = episode_contexts(episode)
    pinned = _retained_policy_ids(organization, causes)
    policies = _policy_contexts(organization, pinned)
    later = _later_completions(organization, subject_id, causes)
    rows = []
    for cause in causes:
        pinned_contexts = [policies[value] for value in pinned[cause.pk] if value in policies]
        contexts = _fact_contexts(cause, pinned_contexts, later)
        if not allows_contexts(scope, EVALUATION_READ, contexts):
            continue
        shows_episode = episode_confirms_cause(cause, state) and allows_contexts(
            scope, EVALUATION_READ, (*contexts, *episode_vector)
        )
        rows.append(_outcome(cause, state if shows_episode else None, contexts))
    return rows
