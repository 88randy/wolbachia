"""Read-only notice outcome projection: no lock, write or transport I/O happens here."""

from typing import Any, cast
from uuid import UUID

from django.db.models import Exists, IntegerField, OuterRef, QuerySet, Subquery, Value
from django.db.models.functions import Coalesce

from organizations.models import Organization
from organizations.scope import EffectiveScope
from people.models import (
    EvaluationCompletion,
    TrainingNoticeCause,
    TrainingNoticeIntent,
    TrainingNoticePublication,
    TrainingNoticeRoute,
)
from people.notices import current_episode, episode_confirms_cause, notice_contexts
from people.permissions import EVALUATION_READ, PeopleContext, allows_contexts
from people.policy import StreakState

# "pending" is the absence of any observation; every other value is a retained publication status.
NOTICE_OUTCOMES = (
    "pending",
    "recipient_unconfigured",
    "recipient_unavailable",
    "delivery_unavailable",
    "superseded",
)


def subject_causes(organization: Organization, subject_id: UUID) -> QuerySet[TrainingNoticeCause]:
    """Third-adverse causes with latest observation, routing and intent in one query."""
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
            # Attempt numbers are consecutive per cause, so the latest one is the count.
            _observations=Coalesce(
                Subquery(latest.values("attempt_number")[:1]),
                Value(0),
                output_field=IntegerField(),
            ),
            _is_published=Exists(
                TrainingNoticePublication.objects.filter(cause=OuterRef("pk"), not_published=False)
            ),
            _has_intent=Exists(TrainingNoticeIntent.objects.filter(cause=OuterRef("pk"))),
            _route_revision=Coalesce(
                Subquery(route.values("revision")[:1]), Value(0), output_field=IntegerField()
            ),
            _route_policy_ids=Subquery(route.values("policy_ids")[:1]),
        )
        .order_by("-created_at", "id")
    )
    return cast(QuerySet[TrainingNoticeCause], rows)


def _outcome(
    cause: TrainingNoticeCause,
    state: StreakState,
    contexts: tuple[PeopleContext, ...],
) -> dict[str, Any]:
    # The queryset excludes null parents; the DB constraint ties them to third_adverse.
    trigger = cast(EvaluationCompletion, cause.completion)
    start = cast(EvaluationCompletion, cause.episode_start)
    evaluation = trigger.attempt.evaluation
    routed = cause._route_revision > 0
    return {
        "id": cause.pk,
        "subject_id": cause.subject_id,
        "created_at": cause.created_at,
        "is_current": episode_confirms_cause(cause, state),
        "adverse_count": state.count,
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
        "policy_version_ids": cause._route_policy_ids if routed else cause.policy_ids,
        "route_revision": cause._route_revision,
        "has_intent": cause._has_intent,
        "outcome": cause._status or "pending",
        "observation_count": cause._observations,
        "observed_at": cause._last_observed_at,
        "is_published": cause._is_published,
    }


def authorized_notice_outcomes(
    organization: Organization, scope: EffectiveScope, subject_id: UUID
) -> list[dict[str, Any]]:
    """A cause shows only when evaluation.read covers its whole current context vector.

    shortcut: authorization runs in Python over one subject's causes (a handful per person) with
    the episode loaded once; move it into SQL if a subject can ever have hundreds of causes.
    """
    causes = list(subject_causes(organization, subject_id))
    if not causes:
        return []
    state, episode = current_episode(organization, subject_id)
    vectors = [(cause, notice_contexts(cause, episode)) for cause in causes]
    return [
        _outcome(cause, state, contexts)
        for cause, contexts in vectors
        if allows_contexts(scope, EVALUATION_READ, contexts)
    ]
