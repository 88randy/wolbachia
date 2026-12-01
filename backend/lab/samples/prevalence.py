"""One source-aware population shared by prevalence and its sample drill-down."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Any, TypedDict, cast
from zoneinfo import ZoneInfo

from django.db.models import (
    Case,
    CharField,
    Exists,
    F,
    OuterRef,
    Q,
    QuerySet,
    Subquery,
    Value,
    When,
)
from django.http import Http404
from django_stubs_ext import WithAnnotations
from rest_framework.exceptions import PermissionDenied

from core.exceptions import FieldValidationError
from field_sync.models import FieldEvent
from geography.models import Quadrant
from lab.samples.models import WolbachiaResultAttempt, WolbachiaSample
from lab.samples.selectors import sample_pair_query
from organizations.models import Center
from organizations.scope import EffectiveScope
from organizations.selectors import filter_by_scope
from reviews.effect_receipts import effective_effects
from uploads.access import UploadActor, current_scope

MAX_PREVALENCE_RANGE_DAYS = 366
PREVALENCE_PERMISSIONS = ("analytics.wolbachia.read", "sample.read")
PREVALENCE_STATUSES = (
    "positive",
    "negative",
    "invalid",
    "disputed",
    "unreceived",
    "missing_result",
    "voided",
    "unapplied",
)
VALID_STATUSES = ("positive", "negative")


class PrevalenceProjection(TypedDict):
    cohort_status: str
    has_effective_source: bool
    selected_status: str | None
    selected_result: str | None


def validate_prevalence_range(values: dict[str, Any]) -> None:
    """The same inclusive local-day window is accepted by both read surfaces."""
    for key in ("date_from", "date_to"):
        if key not in values:
            raise FieldValidationError(key, "required")
    # Leave room for a full local epi week before converting it to UTC instants.
    if values["date_from"] < date.min + timedelta(days=7):
        raise FieldValidationError("date_from", "out_of_range")
    if values["date_from"] > values["date_to"]:
        raise FieldValidationError("date_from", "after_date_to")
    if (values["date_to"] - values["date_from"]).days >= MAX_PREVALENCE_RANGE_DAYS:
        raise FieldValidationError("date_to", "range_too_long")
    if values["date_to"] == date.max:
        raise FieldValidationError("date_to", "out_of_range")


def _paired_population(scope: EffectiveScope) -> Q:
    allowed = Q(pk__isnull=False)
    for permission in PREVALENCE_PERMISSIONS:
        if not scope.allows(permission):
            raise PermissionDenied
        action = Q(pk__in=[])
        for codes, grant in scope.grants:
            if permission in codes:
                action |= sample_pair_query(grant)
        allowed &= action
    return allowed


def _validate_area(actor: UploadActor, scope: EffectiveScope, values: dict[str, Any]) -> None:
    for name, model in (("center", Center), ("quadrant", Quadrant)):
        if values.get(name) is None:
            continue
        rows = model.objects.filter(organization=actor.organization, pk=values[name])
        for permission in PREVALENCE_PERMISSIONS:
            if not filter_by_scope(rows, scope, permission).exists():
                raise Http404


def prevalence_samples(
    actor: UploadActor, values: dict[str, Any]
) -> QuerySet[WithAnnotations[WolbachiaSample, PrevalenceProjection]]:
    """Classify authorized collected samples before aggregate, facet, count or paging.

    Each action independently covers the retained sample and its genuine source
    with one complete paired grant. A second action can only narrow that cohort.
    """
    validate_prevalence_range(values)
    scope = current_scope(actor)
    allowed = _paired_population(scope)
    _validate_area(actor, scope, values)
    zone = ZoneInfo(actor.organization.timezone)
    first = datetime.combine(values["date_from"], time.min, tzinfo=zone)
    last = datetime.combine(values["date_to"] + timedelta(days=1), time.min, tzinfo=zone)
    latest = WolbachiaResultAttempt.objects.filter(sample_id=OuterRef("pk")).order_by("-revision")
    rows = (
        WolbachiaSample.objects.filter(
            allowed, organization=actor.organization, device_time__gte=first, device_time__lt=last
        )
        .filter(
            **{f"{name}_id": values[name] for name in ("center", "quadrant") if values.get(name)}
        )
        .annotate(
            has_effective_source=Exists(
                effective_effects(FieldEvent.objects.filter(pk=OuterRef("event_id")))
            ),
            selected_status=Subquery(latest.values("status")[:1]),
            selected_result=Subquery(latest.values("result")[:1]),
        )
        .annotate(
            cohort_status=Case(
                When(event__voided_at__isnull=False, then=Value("voided")),
                When(has_effective_source=False, then=Value("unapplied")),
                When(receipt__isnull=True, then=Value("unreceived")),
                When(selected_status="valid", then=F("selected_result")),
                When(selected_status__in=("invalid", "disputed"), then=F("selected_status")),
                default=Value("missing_result"),
                output_field=CharField(),
            )
        )
    )
    status = values.get("result_status")
    if status is None:
        return cast("QuerySet[WithAnnotations[WolbachiaSample, PrevalenceProjection]]", rows)
    return cast(
        "QuerySet[WithAnnotations[WolbachiaSample, PrevalenceProjection]]",
        rows.filter(cohort_status__in=VALID_STATUSES if status == "valid" else (status,)),
    )
