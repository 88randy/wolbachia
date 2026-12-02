"""The operations cohorts shared by figures and existing paged source lists."""

from datetime import date, timedelta
from typing import Any

from django.db.models import Exists, F, IntegerField, OuterRef, Q, QuerySet, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.http import Http404
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from analytics.filters import (
    DashboardFilters,
    apply_area,
    parse_filters,
    scoped,
    validate_scope_filters,
)
from analytics.permissions import OPERATIONS_READ
from core.exceptions import FieldValidationError
from core.pagination import StandardPagination
from fleet.models import FuelLoad
from geography.models import Quadrant
from incidents.selectors import scoped_incidents
from organizations.models import Membership
from organizations.scope import Dimension
from organizations.services import effective_scope
from reviews.effect_receipts import effective_effects
from scheduling.models import ScheduledTask
from scheduling.selectors import tasks_with_completion
from shifts.models import Shift, ShiftMotorcycleUse

SOURCE_PERMISSIONS = {"tasks": "schedule.read", "incidents": "incident.read", "fleet": "shift.read"}
TASK_CENTER = "point__block__quadrant__center_id"
TASK_QUADRANT = "point__block__quadrant_id"


class OperationsSourceQuerySerializer(serializers.Serializer[Any]):
    dashboard = serializers.ChoiceField(choices=["operations"], required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    center = serializers.UUIDField(required=False)
    quadrant = serializers.UUIDField(required=False)
    cohort = serializers.ChoiceField(
        choices=[
            "planned",
            "done",
            "open",
            "closed",
            "fuel",
            "kilometres",
            "voided",
            "unapplied",
            "provisional",
        ],
        required=False,
    )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        for key in ("date_from", "date_to", "cohort"):
            if key not in attrs:
                raise FieldValidationError(key, "required")
        return attrs


class OperationsTaskSourceSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    code = serializers.CharField()
    point = serializers.UUIDField(source="point_id")
    date = serializers.DateField(source="due_date")
    is_completed = serializers.BooleanField()


class OperationsShiftSourceSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    code = serializers.CharField()
    dashboard_km = serializers.IntegerField()


class OperationsIncidentSourceSerializer(serializers.Serializer[Any]):
    id = serializers.UUIDField()
    code = serializers.CharField()
    state = serializers.CharField()


class OperationsFleetPagination(StandardPagination):
    def get_paginated_response_schema(self, schema: dict[str, Any]) -> dict[str, Any]:
        result = super().get_paginated_response_schema(schema)
        result["properties"]["dashboard_sources"] = {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "code", "dashboard_km"],
                "properties": {
                    "id": {"type": "string", "format": "uuid"},
                    "code": {"type": "string"},
                    "dashboard_km": {"type": "integer"},
                },
            },
        }
        return result


class OperationsIncidentPagination(StandardPagination):
    def get_paginated_response_schema(self, schema: dict[str, Any]) -> dict[str, Any]:
        result = super().get_paginated_response_schema(schema)
        result["properties"]["dashboard_sources"] = {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "code", "state"],
                "properties": {
                    "id": {"type": "string", "format": "uuid"},
                    "code": {"type": "string"},
                    "state": {"type": "string"},
                },
            },
        }
        return result


def source_filters(values: dict[str, Any]) -> DashboardFilters:
    """The same inclusive local dates and area validation as the dashboard."""
    if values["date_from"] < date.min + timedelta(days=7):
        raise FieldValidationError("date_from", "out_of_range")
    if values["date_to"] == date.max:
        raise FieldValidationError("date_to", "out_of_range")
    return parse_filters({**values, "granularity": "day"}, date.min, 1)


def source_scope_allows(member: Membership, filters: DashboardFilters, permission: str) -> bool:
    """Check a selected source area with one complete paired action grant."""
    scope = effective_scope(member)
    if filters.quadrant is not None and filters.center is None:
        return (
            scoped(Quadrant.objects.all(), member, scope, permission)
            .filter(pk=filters.quadrant)
            .exists()
        )
    return scope.allows(
        permission,
        str(filters.center) if filters.center is not None else None,
        str(filters.quadrant) if filters.quadrant is not None else None,
    )


def validate_source_scope(member: Membership, filters: DashboardFilters, permission: str) -> None:
    scope = effective_scope(member)
    for code in (OPERATIONS_READ, permission):
        if not scope.allows(code):
            raise PermissionDenied
    validate_scope_filters(member, scope, OPERATIONS_READ, filters)
    if not source_scope_allows(member, filters, permission):
        raise Http404


def task_sources(member: Membership, filters: DashboardFilters) -> QuerySet[Any]:
    validate_source_scope(member, filters, "schedule.read")
    scope = effective_scope(member)
    tasks = scoped(ScheduledTask.objects.all(), member, scope, OPERATIONS_READ)
    tasks = scoped(tasks, member, scope, "schedule.read")
    if filters.center is not None:
        tasks = tasks.filter(
            Q(**{TASK_CENTER: filters.center})
            | Q(release_point__quadrant__center_id=filters.center)
        )
    if filters.quadrant is not None:
        tasks = tasks.filter(
            Q(**{TASK_QUADRANT: filters.quadrant}) | Q(release_point__quadrant_id=filters.quadrant)
        )
    tasks = tasks.filter(due_date__gte=filters.date_from, due_date__lte=filters.date_to)
    return tasks_with_completion(tasks, member.organization)


def incident_sources(member: Membership, filters: DashboardFilters) -> QuerySet[Any]:
    validate_source_scope(member, filters, "incident.read")
    rows = scoped_incidents(member, OPERATIONS_READ)
    readable = scoped_incidents(member, "incident.read")
    return apply_area(
        rows.filter(pk__in=readable.values("pk")), filters, "center_id", "quadrant_id"
    )


def _center_query(dimension: Dimension, path: str) -> Q:
    if dimension["mode"] == "all":
        return Q(pk__isnull=False)
    return Q(**{f"{path}__in": dimension["ids"] if dimension["mode"] == "selected" else []})


def fleet_shift_sources(member: Membership, permission: str) -> QuerySet[Shift]:
    """One complete action grant covers EVERY retained motorcycle center of this fleet DTO.

    Work/quadrant facts are deliberately absent. This is not whole-shift authority.
    """
    shifts = Shift.objects.filter(organization=member.organization)
    for code in (OPERATIONS_READ, permission):
        allowed = Q(pk__in=[])
        for codes, grant in effective_scope(member).grants:
            if code not in codes:
                continue
            dimension = grant["centers"]
            hidden = ShiftMotorcycleUse.objects.filter(shift_id=OuterRef("pk")).exclude(
                _center_query(dimension, "motorcycle__center_id")
            )
            eligible = shifts.filter(_center_query(dimension, "motorcycle__center_id")).filter(
                ~Exists(hidden)
            )
            allowed |= Q(pk__in=eligible.values("pk"))
        shifts = shifts.filter(allowed)
    return shifts


def fleet_uses(member: Membership, filters: DashboardFilters) -> QuerySet[ShiftMotorcycleUse]:
    validate_source_scope(member, filters, "shift.read")
    uses = ShiftMotorcycleUse.objects.filter(
        organization=member.organization, shift__in=fleet_shift_sources(member, "shift.read")
    )
    return apply_area(uses, filters, "motorcycle__center_id", None)


def fuel_sources(member: Membership, filters: DashboardFilters) -> QuerySet[FuelLoad]:
    validate_source_scope(member, filters, "motorcycle.read")
    validate_source_scope(member, filters, "shift.read")
    if filters.quadrant is not None:
        raise FieldValidationError("quadrant", "not_applicable")
    scope = effective_scope(member)
    rows = scoped(FuelLoad.objects.all(), member, scope, OPERATIONS_READ)
    rows = scoped(rows, member, scope, "motorcycle.read")
    rows = rows.filter(
        shift__in=fleet_shift_sources(member, "shift.read").filter(
            pk__in=fleet_shift_sources(member, "motorcycle.read").values("pk")
        )
    )
    start, end = filters.bounds(member.organization)
    return apply_area(rows, filters, "motorcycle__center_id", None).filter(
        shift__opened_at_device__gte=start, shift__opened_at_device__lt=end
    )


def classified_fuel(rows: QuerySet[Any], cohort: str) -> QuerySet[Any]:
    if cohort == "voided":
        return rows.filter(event__voided_at__isnull=False)
    if cohort == "unapplied":
        return rows.filter(event__voided_at__isnull=True).exclude(
            pk__in=effective_effects(rows, "event").values("pk")
        )
    if cohort != "fuel":
        if cohort != "provisional":
            raise FieldValidationError("cohort", "invalid_choice")
        return effective_effects(rows, "event").filter(provisional=True)
    return effective_effects(rows, "event").filter(provisional=False)


def selected_incidents(member: Membership, values: dict[str, Any]) -> QuerySet[Any]:
    filters = source_filters(values)
    rows = incident_sources(member, filters)
    if values["cohort"] == "open":
        return rows.filter(state="open")
    if values["cohort"] != "closed":
        raise FieldValidationError("cohort", "invalid_choice")
    start, end = filters.bounds(member.organization)
    return rows.filter(state="closed", server_received_at__gte=start, server_received_at__lt=end)


def selected_tasks(member: Membership, values: dict[str, Any]) -> QuerySet[Any]:
    rows = task_sources(member, source_filters(values))
    if values["cohort"] == "done":
        return rows.filter(is_completed=True)
    if values["cohort"] != "planned":
        raise FieldValidationError("cohort", "invalid_choice")
    return rows


def selected_fleet_shifts(member: Membership, values: dict[str, Any]) -> QuerySet[Any]:
    filters = source_filters(values)
    if filters.quadrant is not None:
        raise FieldValidationError("quadrant", "not_applicable")
    uses = fleet_uses(member, filters)
    if values["cohort"] == "open":
        uses = uses.filter(shift__status="open", ended_event__isnull=True)
    elif values["cohort"] == "kilometres":
        validate_source_scope(member, filters, "motorcycle.read")
        uses = uses.filter(shift__in=fleet_shift_sources(member, "motorcycle.read"))
        start, end = filters.bounds(member.organization)
        uses = uses.filter(
            ended_event__isnull=False,
            shift__opened_at_device__gte=start,
            shift__opened_at_device__lt=end,
        )
    else:
        raise FieldValidationError("cohort", "invalid_choice")
    km = (
        uses.filter(shift_id=OuterRef("pk"))
        .order_by()
        .values("shift_id")
        .annotate(total=Sum(F("end_km") - F("start_km")))
    )
    return (
        Shift.objects.filter(organization=member.organization, pk__in=uses.values("shift_id"))
        .annotate(
            dashboard_km=Coalesce(
                Subquery(km.values("total")), Value(0), output_field=IntegerField()
            )
        )
        .order_by("-opened_at_device", "pk")
    )
