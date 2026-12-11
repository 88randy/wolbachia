"""ARCO request deadlines, transitions and reminders (#120).

Both clocks count business days of the organization (`holidays.business_days`), on the server only:
the response is due 20 business days after the request is received, the fulfilment 15 business days
after the response is communicated. Each clock can be extended once by an equal period.
"""

from dataclasses import dataclass
from datetime import date, datetime
from http import HTTPStatus
from typing import Any

from django.db import DatabaseError, transaction

from accounts.models import User
from core.exceptions import DomainError
from core.time import localdate, server_now
from holidays import business_days
from holidays.business_days import BusinessCalendar, HolidayCalendarMissingError
from organizations.exceptions import AdministrationBusyError
from organizations.models import Organization
from privacy.models import ArcoEvent, ArcoRequest
from privacy.permissions import ARCO_MANAGE, ARCO_READ

RESPONSE_DAYS = 20
FULFILMENT_DAYS = 15
REMINDER_THRESHOLDS = (1, 5, 10)

Status = ArcoRequest.Status
Stage = ArcoEvent.Stage
TERMINAL = (Status.RESOLVED, Status.REJECTED)
# Forward-only: a status can only move to a higher rank (resolved and rejected end the request).
RANK = {
    Status.RECEIVED: 0,
    Status.IN_PROGRESS: 1,
    Status.RESPONDED: 2,
    Status.RESOLVED: 3,
    Status.REJECTED: 3,
}


def _blocked(reason: str, **params: Any) -> list[dict[str, Any]]:  # noqa: ANN401
    return [{"reason": reason, "unblocked_by_role": "", "link": "", "params": params}]


class ArcoConflictError(DomainError):
    status_code = HTTPStatus.CONFLICT

    def __init__(self, code: str, **params: Any) -> None:  # noqa: ANN401
        super().__init__()
        self.code = code
        self.blocked_by = _blocked(code, **params)


def active_clock(item: ArcoRequest) -> tuple[str, date] | None:
    """The clock still running (`response` or `fulfilment`) and its deadline; None once closed."""
    if item.status in TERMINAL:
        return None
    if item.status == Status.RESPONDED and item.fulfilment_due_on is not None:
        return Stage.FULFILMENT, item.fulfilment_due_on
    return Stage.RESPONSE, item.due_on


def due_for_received(organization: Organization, received_on: date) -> date:
    """Raises `HolidayCalendarMissingError` (409 `holiday_calendar_missing`): never a guessed date."""
    return business_days.add(organization, received_on, RESPONSE_DAYS)


def remaining_business_days(
    item: ArcoRequest, calendar: BusinessCalendar, today: date | None = None
) -> int | None:
    """Business days left on the active clock (negative when overdue); None when closed or when
    a needed calendar year is not configured (the deadline itself is already stored)."""
    clock = active_clock(item)
    if clock is None:
        return None
    try:
        return calendar.between(today or localdate(calendar.organization), clock[1])
    except HolidayCalendarMissingError:
        return None


@dataclass(frozen=True)
class Transition:
    status: str
    reason: str


@dataclass(frozen=True)
class Extension:
    stage: str
    justification: str


def _locked(item: ArcoRequest) -> ArcoRequest:
    """Try-lock the row inside the caller's transaction: contention is a retryable 429."""
    try:
        return ArcoRequest.objects.select_for_update(nowait=True).get(
            pk=item.pk, organization_id=item.organization_id
        )
    except DatabaseError as error:
        if getattr(error.__cause__, "sqlstate", None) in {"55P03", "40P01"}:
            raise AdministrationBusyError from error
        raise


def assign_owner(item: ArcoRequest, owner: User | None) -> ArcoRequest:
    """Change the owner of an open request, under the same lock as every other change."""
    with transaction.atomic():
        row = _locked(item)
        if row.status in TERMINAL:
            raise ArcoConflictError("arco_request_closed")
        row.owner = owner
        row.save(update_fields=["owner"])
    return row


def transition(item: ArcoRequest, actor: User, change: Transition) -> ArcoRequest:
    """Move the request forward; `responded` starts the fulfilment clock, an outcome closes it."""
    organization = item.organization
    status, reason = change.status, change.reason
    with transaction.atomic():
        row = _locked(item)
        if row.status in TERMINAL:
            raise ArcoConflictError("arco_request_closed")
        if RANK[Status(status)] <= RANK[Status(row.status)]:
            raise ArcoConflictError(
                "arco_transition_not_forward", from_status=row.status, to_status=status
            )
        previous, row.status = row.status, status
        if status == Status.RESPONDED:
            today = localdate(organization)
            row.responded_on = today
            row.fulfilment_due_on = business_days.add(organization, today, FULFILMENT_DAYS)
        elif status in TERMINAL:
            row.resolution_note = reason
            row.resolved_at = server_now()
        row.save()
        ArcoEvent.objects.create(
            organization_id=row.organization_id,
            created_by=actor,
            arco_request=row,
            kind=ArcoEvent.Kind.TRANSITION,
            from_status=previous,
            to_status=status,
            reason=reason,
        )
    return row


def extend(item: ArcoRequest, actor: User, change: Extension) -> ArcoRequest:
    """One justified extension per clock, by an equal period, only before that deadline passes."""
    organization = item.organization
    stage, justification = change.stage, change.justification
    with transaction.atomic():
        row = _locked(item)
        if row.status in TERMINAL:
            raise ArcoConflictError("arco_request_closed")
        clock = active_clock(row)
        if clock is None or clock[0] != stage:
            raise ArcoConflictError("arco_extension_stage_not_active", stage=stage)
        if ArcoEvent.objects.filter(
            arco_request=row, kind=ArcoEvent.Kind.EXTENSION, stage=stage
        ).exists():
            raise ArcoConflictError("arco_extension_used", stage=stage)
        current = clock[1]
        if localdate(organization) > current:
            raise ArcoConflictError("arco_deadline_passed", stage=stage)
        days = RESPONSE_DAYS if stage == Stage.RESPONSE else FULFILMENT_DAYS
        new_due = business_days.add(organization, current, days)
        if stage == Stage.RESPONSE:
            row.due_on = new_due
        else:
            row.fulfilment_due_on = new_due
        row.save()
        ArcoEvent.objects.create(
            organization_id=row.organization_id,
            created_by=actor,
            arco_request=row,
            kind=ArcoEvent.Kind.EXTENSION,
            stage=stage,
            reason=justification,
            previous_due_on=current,
            new_due_on=new_due,
        )
    return row


def reminder_threshold(remaining: int) -> int | None:
    """The reminder band a request is in: 10, 5 or 1 business days left (None when further or
    overdue). Reminding by band, not by exact day, still reaches a request after a missed run."""
    return next((limit for limit in REMINDER_THRESHOLDS if 0 <= remaining <= limit), None)


def notify_arco_deadlines(now: datetime | None = None) -> int:
    """One pass over every organization; idempotent per (request, clock, threshold, recipient)."""
    from field_sync.selectors import captured_scope, membership_snapshots
    from notifications.operations import Notice, deliver, members_allowed

    sent = 0
    for organization in Organization.objects.filter(is_active=True):
        calendar = BusinessCalendar(organization)
        today = localdate(organization, now)
        managers = members_allowed(organization, (ARCO_MANAGE,), (None, None))
        for item in ArcoRequest.objects.filter(organization=organization).exclude(
            status__in=TERMINAL
        ):
            clock = active_clock(item)
            remaining = remaining_business_days(item, calendar, today)
            if (
                clock is None
                or remaining is None
                or (limit := reminder_threshold(remaining)) is None
            ):
                continue
            notice = Notice(
                code=f"arco.{clock[0]}_due",
                # The deadline is part of the identity: an extension earns its own 10/5/1 reminders.
                source_key=f"{item.pk}:{clock[1].isoformat()}:{limit}",
                params={"arco_request_id": str(item.pk), "days": limit},
                object_kind="arco_request",
                object_id=item.pk,
            )
            # An owner who lost ARCO access hears nothing (the notice would link to a hidden request).
            owner = next(
                (
                    member
                    for member in membership_snapshots(organization).filter(user_id=item.owner_id)
                    if captured_scope(member).allows(ARCO_READ, None, None)
                ),
                None,
            )
            if owner is not None:
                sent += deliver(Notice(**{**notice.__dict__, "is_owner": True}), owner) is not None
            sent += sum(
                deliver(notice, member) is not None
                for member in managers
                if owner is None or member.pk != owner.pk
            )
    return sent
