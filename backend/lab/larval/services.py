"""Larval writes: one organization lock orders the module gate, the code sequence and the insert."""

from dataclasses import dataclass
from datetime import datetime
from http import HTTPStatus
from typing import Any
from uuid import UUID

from django.http import Http404

from core.exceptions import AlreadyVoidedError, DomainError, FieldValidationError
from core.time import localdate
from core.void_reason import validate_void_reason
from geography.models import Quadrant
from lab.larval.models import (
    COUNT_FIELDS,
    LarvalModuleSetting,
    LarvalSurvey,
    LarvalSurveyVoid,
)
from lab.larval.permissions import LARVAL_SURVEY_CREATE
from lab.larval.protocols import DEFAULT_ADOPTED, METRIC_CODES, PROTOCOL_CODE, SPECIES
from organizations.models import Membership, Organization
from organizations.services import effective_scope, lock_organization_configuration

# Egg/ovitrap inputs are never survey inputs (OP08): a payload naming them is refused.
FORBIDDEN_SOURCE_FIELDS = ("egg_count", "eggs", "reading", "ovitrap", "bag", "paddle")


class LarvalModuleDisabledError(DomainError):
    code = "module_disabled"
    status_code = HTTPStatus.CONFLICT

    def __init__(self) -> None:
        super().__init__()
        self.blocked_by = [{"reason": "module_disabled", "unblocked_by_role": "admin", "link": ""}]


@dataclass(frozen=True)
class ModuleState:
    enabled: bool
    adopted_metrics: tuple[str, ...]
    since: datetime | None


def module_state(organization: Organization) -> ModuleState:
    latest = (
        LarvalModuleSetting.objects.for_org(organization).order_by("-created_at", "-id").first()
    )
    if latest is None:
        return ModuleState(False, DEFAULT_ADOPTED, None)
    return ModuleState(latest.enabled, tuple(latest.adopted_metrics), latest.created_at)


def set_module(
    membership: Membership, enabled: bool, adopted_metrics: list[str] | None
) -> ModuleState:
    """Append a setting; disabling keeps every survey and its reads."""
    with lock_organization_configuration(membership.organization_id) as locked:
        adopted = (
            list(adopted_metrics)
            if adopted_metrics is not None
            else list(module_state(locked).adopted_metrics)
        )
        if not set(adopted) <= set(METRIC_CODES):
            raise FieldValidationError("adopted_metrics", "unknown_metric")
        LarvalModuleSetting.objects.create(
            organization=locked,
            created_by=membership.user,
            enabled=enabled,
            adopted_metrics=sorted(set(adopted), key=METRIC_CODES.index),
        )
        return module_state(locked)


def validate_counts(values: dict[str, Any]) -> None:
    """Coded, field-level refusal of impossible counts (also enforced by a CHECK constraint)."""
    if values["houses_positive"] > values["houses_inspected"]:
        raise FieldValidationError("houses_positive", "exceeds_inspected")
    if values["containers_positive"] > values["containers_inspected"]:
        raise FieldValidationError("containers_positive", "exceeds_inspected")
    if values["houses_positive_pupae"] > values["houses_inspected"]:
        raise FieldValidationError("houses_positive_pupae", "exceeds_inspected")
    if values["houses_positive_pupae"] > values["total_pupae"]:
        raise FieldValidationError("total_pupae", "below_houses_positive_pupae")


def create_survey(membership: Membership, values: dict[str, Any]) -> LarvalSurvey:
    organization = membership.organization
    quadrant = Quadrant.objects.for_org(organization).filter(pk=values["quadrant"]).first()
    scope = effective_scope(membership)
    # A foreign quadrant and a quadrant outside the caller's scope are indistinguishable.
    if quadrant is None or not scope.allows(
        LARVAL_SURVEY_CREATE, str(quadrant.center_id), str(quadrant.pk)
    ):
        raise Http404
    with lock_organization_configuration(organization.pk) as locked:
        if not module_state(locked).enabled:
            raise LarvalModuleDisabledError
        if values["protocol"] != PROTOCOL_CODE:
            raise FieldValidationError("protocol", "unknown_protocol")
        if values["species"] not in SPECIES:
            raise FieldValidationError("species", "species_protocol_mismatch")
        if values["surveyed_on"] > localdate(locked):
            raise FieldValidationError("surveyed_on", "future_date")
        validate_counts(values)
        number = LarvalSurvey.objects.for_org(locked).count() + 1
        return LarvalSurvey.objects.create(
            organization=locked,
            created_by=membership.user,
            code=f"LS-{number:05d}",
            center_id=quadrant.center_id,
            quadrant=quadrant,
            surveyed_on=values["surveyed_on"],
            species=values["species"],
            protocol=values["protocol"],
            **{name: values[name] for name in COUNT_FIELDS},
        )


def void_survey(membership: Membership, survey_id: UUID, reason: str) -> None:
    """The row lock arbitrates concurrent voids; the original survey is never modified."""
    cleaned = validate_void_reason(reason, "reason")
    with lock_organization_configuration(membership.organization_id) as locked:
        if not module_state(locked).enabled:
            raise LarvalModuleDisabledError
        survey = LarvalSurvey.objects.for_org(locked).select_for_update().get(pk=survey_id)
        if LarvalSurveyVoid.objects.filter(survey=survey).exists():
            raise AlreadyVoidedError
        LarvalSurveyVoid.objects.create(
            organization=locked, created_by=membership.user, survey=survey, reason=cleaned
        )
