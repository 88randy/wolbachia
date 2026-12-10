"""fuel.load: immutable capture with review-only advisories and explicit provisional history."""

from copy import deepcopy
from dataclasses import replace
from decimal import Decimal
from typing import Any, cast
from uuid import UUID

from field_sync.exceptions import EventNeedsReview, EventRejected
from field_sync.registry import EventContext
from fleet.codes import FUEL_CURRENCY_MISMATCH, FUEL_EFFICIENCY_REVIEW, FUEL_MOTORCYCLE_MISMATCH
from fleet.models import EfficiencyStatus, FuelLoad
from organizations.currency import currency_at
from reviews.effect_receipts import effective_effects
from rules.selectors import list_parameters_with_current, to_number
from shifts.access import lock_motorcycle
from shifts.codes import MOTORCYCLE_UNKNOWN, ODOMETER_DECREASED, SHIFT_NOT_OPEN
from shifts.models import Motorcycle, Shift, ShiftMotorcycleUse, ShiftStatus
from shifts.selectors import highest_recorded_km, motorcycle_use_at
from uploads.models import UploadVerification

MIN_KEY = "fuel_efficiency_min_km_l"
MAX_KEY = "fuel_efficiency_max_km_l"


def apply_fuel_load(ctx: EventContext, values: dict[str, Any]) -> None:
    """Called in sync's savepoint, after account/courier locks; never prevents shift closure."""
    from shifts.services import _has_motorcycle_scope

    # Judged at device_time: a draft captured offline before a currency change keeps its currency.
    expected = currency_at(ctx.organization, ctx.envelope.device_time)
    if values["currency"] != expected:
        raise EventRejected(FUEL_CURRENCY_MISMATCH, {"currency": expected})
    motorcycle = Motorcycle.objects.filter(
        organization=ctx.organization, code=values["motorcycle_id"], voided_at__isnull=True
    ).first()
    if motorcycle is None or not _has_motorcycle_scope(ctx, motorcycle):
        raise EventRejected(MOTORCYCLE_UNKNOWN)
    with lock_motorcycle(motorcycle) as locked:
        if not _has_motorcycle_scope(ctx, locked):
            raise EventRejected(MOTORCYCLE_UNKNOWN)
        if ctx.envelope.shift_id is None:
            raise EventRejected(SHIFT_NOT_OPEN)
        shift = Shift.objects.filter(
            pk=ctx.envelope.shift_id, organization=ctx.organization, courier=ctx.user
        ).first()
        if shift is None:
            raise EventRejected(SHIFT_NOT_OPEN)
        use = motorcycle_use_at(shift, ctx.envelope.device_time)
        if shift.status != ShiftStatus.OPEN and (
            use is None or not _is_reviewed_historical_use(ctx, use)
        ):
            raise EventRejected(SHIFT_NOT_OPEN)
        if use is None or use.motorcycle_id != locked.pk:
            raise EventRejected(FUEL_MOTORCYCLE_MISMATCH)
        review_signal = _insert_fuel(ctx, use, values)
    # Leave the lock's nested savepoint normally so sync can keep provisional evidence.
    if review_signal is not None:
        raise review_signal


def _is_reviewed_historical_use(ctx: EventContext, use: ShiftMotorcycleUse) -> bool:
    return (
        ctx.review_authorization is not None
        and use.ended_at_device is not None
        and use.started_at_device <= ctx.envelope.device_time <= use.ended_at_device
    )


def _thresholds(ctx: EventContext) -> dict[str, Any]:
    if ctx.review_authorization is not None:
        from fleet.review_facts import frozen_thresholds

        return frozen_thresholds(ctx)
    versions = list_parameters_with_current(ctx.organization, ctx.envelope.device_time).filter(
        key__in=[MIN_KEY, MAX_KEY]
    )
    version_fields = (
        "key",
        "value_type",
        "current_value",
        "current_version_id",
        "current_effective_from",
    )
    # One statement snapshot supplies both limits and the versions they are attributed to.
    threshold_rows = list(versions.values(*version_fields))
    limits = {row["key"]: row["current_value"] for row in threshold_rows}
    provenance = {
        row["key"]: {
            "version_id": None
            if row["current_version_id"] is None
            else str(row["current_version_id"]),
            "value": None
            if row["current_value"] is None
            else to_number(row["value_type"], row["current_value"]),
            "effective_from": None
            if row["current_effective_from"] is None
            else row["current_effective_from"].isoformat(),
        }
        for row in threshold_rows
    }
    return {
        "threshold_min": limits.get(MIN_KEY),
        "threshold_max": limits.get(MAX_KEY),
        "rule_provenance": provenance,
    }


def _comparable_baseline(
    ctx: EventContext, motorcycle: Motorcycle, values: dict[str, Any]
) -> FuelLoad | None:
    if ctx.review_authorization is not None:
        from fleet.review_facts import frozen_baseline

        return frozen_baseline(ctx)
    history = effective_effects(
        FuelLoad.objects.filter(
            organization=ctx.organization,
            motorcycle=motorcycle,
            event__voided_at__isnull=True,
        ),
        "event",
    )
    # Late uploads cannot rewrite an already measured interval. Equal timestamps are unknown.
    if (
        not values["is_full_refill"]
        or history.filter(event__device_time__gte=ctx.envelope.device_time).exists()
    ):
        return None
    previous = history.filter(event__device_time__lt=ctx.envelope.device_time).first()
    if previous is None or not previous.is_full_refill:
        return None
    return cast(FuelLoad, previous)


def _insert_fuel(
    ctx: EventContext, use: ShiftMotorcycleUse, values: dict[str, Any]
) -> EventNeedsReview | None:
    baseline, thresholds, previous_km = _comparison_readings(ctx, use.motorcycle, values)
    decreased = previous_km is not None and values["odometer_km"] < previous_km
    efficiency = (
        None
        if baseline is None or decreased
        else Decimal(values["odometer_km"] - baseline.odometer_km) / values["litres"]
    )
    minimum, maximum = thresholds["threshold_min"], thresholds["threshold_max"]
    outside = efficiency is not None and (
        (minimum is not None and efficiency < minimum)
        or (maximum is not None and efficiency > maximum)
    )
    state = (
        EfficiencyStatus.UNAVAILABLE
        if efficiency is None
        else (EfficiencyStatus.REVIEW if outside else EfficiencyStatus.OK)
    )
    from fleet.review_facts import calculation_facts

    ctx.observed_facts.update(
        deepcopy(calculation_facts(ctx, use.motorcycle, (baseline, thresholds, previous_km)))
    )
    ctx.observed_facts["fuel_assessment"] = {
        "efficiency_km_l": None if efficiency is None else str(efficiency),
        "efficiency_status": state,
        "provisional": bool(ctx.review_code or decreased or outside),
    }
    FuelLoad.objects.create(
        organization=ctx.organization,
        created_by=ctx.user,
        event_id=ctx.envelope.id,
        shift=use.shift,
        motorcycle=use.motorcycle,
        **{key: value for key, value in values.items() if key != "motorcycle_id"},
        receipt_pending=not _receipt_verified(ctx, values["receipt_upload_id"]),
        efficiency_km_l=efficiency,
        efficiency_status=state,
        baseline=baseline,
        provisional=bool(ctx.review_code or decreased or outside),
        **thresholds,
    )
    params = {
        **thresholds,
        "threshold_min": None if minimum is None else str(minimum),
        "threshold_max": None if maximum is None else str(maximum),
        "baseline_id": None if baseline is None else str(baseline.pk),
        "efficiency_km_l": None if efficiency is None else str(efficiency),
    }
    if decreased:
        return EventNeedsReview(
            ODOMETER_DECREASED,
            {**params, "previous_km": previous_km, "odometer_km": values["odometer_km"]},
        )
    if outside:
        return EventNeedsReview(FUEL_EFFICIENCY_REVIEW, params)
    return None


def _receipt_verified(ctx: EventContext, upload_id: UUID | None) -> bool:
    """A receipt counts only when the referenced photo exists and passed sanitization."""
    return (
        upload_id is not None
        and UploadVerification.objects.filter(
            organization=ctx.organization,
            upload__public_id=upload_id,
            upload__uploader=ctx.user,
        ).exists()
    )


def _comparison_readings(
    ctx: EventContext, motorcycle: Motorcycle, values: dict[str, Any]
) -> tuple[FuelLoad | None, dict[str, Any], int | None]:
    from fleet.review_facts import (
        causal_comparison_maximum,
        frozen_comparison,
        is_change_dependent_fuel,
    )

    is_causal = is_change_dependent_fuel(ctx)
    comparison_ctx = replace(ctx, review_authorization=None) if is_causal else ctx
    thresholds = _thresholds(comparison_ctx)
    baseline = _comparable_baseline(comparison_ctx, motorcycle, values)
    if is_causal:
        previous_km = causal_comparison_maximum(ctx, motorcycle)
    else:
        previous_km = highest_recorded_km(motorcycle)
        if ctx.review_authorization is not None:
            original_maximum = frozen_comparison(ctx)["highest_recorded_km"]
            readings = [value for value in (previous_km, original_maximum) if value is not None]
            previous_km = max(readings) if readings else None
    return baseline, thresholds, previous_km
