"""Scoped current and capture-time projections. GET paths never materialize tasks."""

from collections.abc import Iterable
from datetime import date, datetime, time, timedelta
from typing import Any, cast
from uuid import UUID
from zoneinfo import ZoneInfo

from django.db.models import (
    Case,
    CharField,
    Count,
    DateField,
    Exists,
    F,
    Func,
    IntegerField,
    Min,
    OuterRef,
    Q,
    QuerySet,
    Subquery,
    Value,
    When,
)
from django.db.models.functions import Cast, Coalesce, Concat, TruncDate
from django.utils import timezone
from rest_framework.exceptions import NotFound

from core.exceptions import FieldValidationError
from core.time import epi_week_start
from field_sync.envelope import EventEnvelope
from field_sync.models import FieldEvent
from field_sync.producers import ProducerContext
from geography.models import Block, Quadrant, SamplingPoint
from geography.selectors import get_quadrant, visible_quadrants
from organizations.models import Membership, Organization
from organizations.selectors import filter_by_effective_scope
from organizations.services import effective_scope
from ovitraps.lifecycle.models import RemovalAttempt
from ovitraps.models import Ovitrap, OvitrapReading
from reviews.effect_receipts import effective_effects
from rules.selectors import get_values_in_force
from scheduling.models import (
    AssignmentVersion,
    RiskCategoryVersion,
    ScheduledTask,
    ScheduleRevision,
    TaskOwnership,
)
from scheduling.permissions import SCHEDULE_READ

DEFAULT_DAILY_TARGET = 40
DAYS_PER_WEEK = 7
COMPLETING_ACTIONS = ("place", "check")
# Any date before the planning window (2020..2100) keeps week indexes positive.
WEEK_ANCHOR = date(2000, 1, 5)


def week_start(organization: Organization, day: date) -> date:
    """Accept a local calendar date; normalize using the shared epi-week helper."""
    return epi_week_start(day, organization.epi_week)


def local_midnight(organization: Organization, day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=ZoneInfo(organization.timezone))


def schedule_revision(organization: Organization) -> int:
    latest = (
        ScheduleRevision.objects.filter(organization=organization).order_by("-revision").first()
    )
    return latest.revision if latest else 0


def assignment_at(quadrant: Quadrant, instant: datetime) -> AssignmentVersion | None:
    """Resolve capture ownership after any number of later supersessions."""
    return (
        AssignmentVersion.objects.filter(
            organization_id=quadrant.organization_id, quadrant=quadrant, valid_from__lte=instant
        )
        .order_by("-valid_from", "-version")
        .first()
    )


def current_assignments(
    organization: Organization, quadrants: Iterable[Quadrant], instant: datetime
) -> dict[UUID, AssignmentVersion]:
    """`assignment_at` for many quadrants in one query: the same row each call would pick."""
    current: dict[UUID, AssignmentVersion] = {}
    for version in AssignmentVersion.objects.filter(
        organization=organization,
        quadrant_id__in=[quadrant.pk for quadrant in quadrants],
        valid_from__lte=instant,
    ).order_by("-valid_from", "-version"):
        current.setdefault(version.quadrant_id, version)
    return current


def current_risks(membership: Membership, start: date) -> QuerySet[RiskCategoryVersion]:
    latest = RiskCategoryVersion.objects.filter(block=OuterRef("block"), week_start=start).order_by(
        "-version"
    )
    return cast(
        "QuerySet[RiskCategoryVersion]",
        filter_by_effective_scope(
            RiskCategoryVersion.objects.filter(
                organization=membership.organization,
                week_start=start,
                pk=Subquery(latest.values("pk")[:1]),
            ).select_related("block__quadrant"),
            membership,
            SCHEDULE_READ,
        ),
    )


def scoped_block(membership: Membership, identifier: UUID, permission: str) -> Block:
    blocks = filter_by_effective_scope(
        Block.objects.filter(organization=membership.organization).select_related(
            "quadrant__center"
        ),
        membership,
        permission,
    )
    block = blocks.filter(pk=identifier).first()
    if block is None:
        raise NotFound
    return cast(Block, block)


def courier_member(membership: Membership, identifier: UUID) -> Membership:
    courier = (
        Membership.objects.select_related("user", "organization")
        .filter(
            organization=membership.organization,
            user_id=identifier,
            is_active=True,
            user__is_active=True,
        )
        .first()
    )
    if courier is None or not effective_scope(courier).allows("field_event.sync"):
        raise NotFound
    return courier


def check_courier_scope(courier: Membership, quadrant: Quadrant) -> None:
    if not effective_scope(courier).allows(
        "field_event.sync", str(quadrant.center_id), str(quadrant.pk)
    ):
        raise NotFound


def validate_filters(membership: Membership, query: dict[str, Any], permission: str) -> None:
    if identifier := query.get("quadrant"):
        get_quadrant(membership, identifier, permission)
    if identifier := query.get("block"):
        scoped_block(membership, identifier, permission)
    if (identifier := query.get("center")) and not visible_quadrants(membership, permission).filter(
        center_id=identifier
    ).exists():
        raise NotFound
    if identifier := query.get("courier"):
        courier = courier_member(membership, identifier)
        grant = effective_scope(courier)
        if not any(
            grant.allows("field_event.sync", str(quadrant.center_id), str(quadrant.pk))
            for quadrant in visible_quadrants(membership, permission)
        ):
            raise NotFound


def task_query(
    membership: Membership, start: date, permission: str = SCHEDULE_READ
) -> QuerySet[ScheduledTask]:
    tasks = filter_by_effective_scope(
        ScheduledTask.objects.filter(
            organization=membership.organization,
            due_date__gte=start,
            due_date__lt=start + timedelta(days=DAYS_PER_WEEK),
        ),
        membership,
        permission,
    )
    return _task_projection(tasks, membership.organization, start)


def _week_index(day: F, anchor: date) -> Func:
    """Epi weeks are 7-day buckets aligned on `anchor` (a core.time week start): date - date is days."""
    return Func(
        day,
        Value(anchor, output_field=DateField()),
        template=f"((%(expressions)s) / {DAYS_PER_WEEK})",
        arg_joiner=" - ",
        output_field=IntegerField(),
    )


def _completing_captures(
    effects: QuerySet[Any], organization: Organization, anchor: date
) -> QuerySet[Any]:
    """Effective captures dated from the task's due date to the end of its epi week (#374).

    A capture belongs to the latest same point/action task due on or before its local date,
    so an exact-date task keeps its capture and no capture completes two tasks.
    """
    later_task = ScheduledTask.objects.filter(
        organization=organization,
        point_id=OuterRef(OuterRef("point_id")),
        action=OuterRef(OuterRef("action")),
        due_date__gt=OuterRef(OuterRef("due_date")),
        due_date__lte=OuterRef("capture_date"),
    )
    return cast(
        "QuerySet[Any]",
        effective_effects(effects, "event")
        .annotate(
            capture_date=TruncDate("event__device_time", tzinfo=ZoneInfo(organization.timezone))
        )
        .annotate(capture_week=_week_index(F("capture_date"), anchor))
        .filter(capture_date__gte=OuterRef("due_date"), capture_week=OuterRef("due_week"))
        .filter(~Exists(later_task)),
    )


def capture_due_date(
    organization: Organization, point_id: UUID, envelope: EventEnvelope
) -> date | None:
    """The due date a place/check capture comes before (#391), else None.

    Same buckets as #374 (organization-local date, organization epi week): a capture is early
    only when its week has a task for the point/action and every such task is due after the
    capture's local date. The earliest of them (a later B33 or replanned task included) is the
    due date it anticipates; a task due on or before the date makes the capture on time.
    """
    day = envelope.device_time.astimezone(ZoneInfo(organization.timezone)).date()
    start = epi_week_start(day, organization.epi_week)
    earliest = ScheduledTask.objects.filter(
        organization=organization,
        point_id=point_id,
        action=envelope.type.removeprefix("ovitrap."),
        due_date__gte=start,
        due_date__lt=start + timedelta(days=DAYS_PER_WEEK),
    ).aggregate(earliest=Min("due_date"))["earliest"]
    return earliest if earliest is not None and earliest > day else None


def _task_projection(
    tasks: QuerySet[Any], organization: Organization, start: date
) -> QuerySet[Any]:
    from releases.models import Release

    releases = Release.objects.filter(organization=organization, schedule_task_id=OuterRef("pk"))
    owners = TaskOwnership.objects.filter(task=OuterRef("pk")).order_by("-revision")
    risk = RiskCategoryVersion.objects.filter(
        block_id=OuterRef("point__block_id"), week_start=start
    ).order_by("-version")
    anchor = epi_week_start(WEEK_ANCHOR, organization.epi_week)
    placements = _completing_captures(
        Ovitrap.objects.filter(
            organization=organization,
            sampling_point_id=OuterRef("point_id"),
            event__voided_at__isnull=True,
            # ovitrap.replace also creates an Ovitrap but is not a placement and publishes
            # no assignments delta (#379): select the exact registered event type.
            event__type="ovitrap.place",
        ),
        organization,
        anchor,
    )
    readings = _completing_captures(
        OvitrapReading.objects.filter(
            organization=organization,
            ovitrap__sampling_point_id=OuterRef("point_id"),
            event__voided_at__isnull=True,
        ),
        organization,
        anchor,
    )
    # A remove task is not week-bucketed: any effective removal at its point applied after the
    # task was planned completes it (an earlier removal already retired the trap, so no task
    # would exist). Void or an in_review source reopens it, like place/check.
    removals = effective_effects(
        RemovalAttempt.objects.filter(
            organization=organization,
            ovitrap__sampling_point_id=OuterRef("point_id"),
            created_at__gte=OuterRef("created_at"),
        ),
        "event",
    )
    annotated = (
        tasks.select_related(
            "organization",
            "point__block__quadrant",
            "release_point__quadrant",
            "release_point_version",
        )
        .annotate(due_week=_week_index(F("due_date"), anchor))
        .annotate(
            task_code=Concat(
                Coalesce("point__code", "release_point__code"),
                Value(":"),
                "action",
                Value(":"),
                Cast("due_date", CharField()),
            ),
            courier_id=Subquery(owners.values("courier_id")[:1]),
            owner_revision=Coalesce(Subquery(owners.values("revision")[:1]), Value(0)),
            source=Subquery(risk.values("source")[:1]),
            origin=Subquery(risk.values("origin_id")[:1]),
            protocol=Subquery(risk.values("protocol")[:1]),
            risk_category=Subquery(risk.values("category")[:1]),
            is_completed=Case(
                When(action="place", then=Exists(placements)),
                When(action="release", then=Exists(releases)),
                When(action="remove", then=Exists(removals)),
                default=Exists(readings),
            ),
        )
        .annotate(
            risk_rank=Case(
                When(risk_category="high", then=Value(3)),
                When(risk_category="medium", then=Value(2)),
                When(risk_category="low", then=Value(1)),
                default=Value(0),
            )
        )
    )
    return cast(
        "QuerySet[ScheduledTask]",
        annotated.order_by(
            "-risk_rank", "due_date", "point__code", "release_point__code", "action", "id"
        ),
    )


def tasks_with_completion(
    tasks: QuerySet[ScheduledTask], organization: Organization
) -> QuerySet[ScheduledTask]:
    """Any task window with the `is_completed` projection (same rule as the weekly plan)."""
    return cast("QuerySet[ScheduledTask]", _task_projection(tasks, organization, date.min))


def filtered_tasks(
    membership: Membership, query: dict[str, Any], permission: str = SCHEDULE_READ
) -> QuerySet[ScheduledTask]:
    validate_filters(membership, query, permission)
    start = week_start(membership.organization, query["week"])
    tasks = task_query(membership, start, permission)
    if day := query.get("day"):
        if week_start(membership.organization, day) != start:
            raise FieldValidationError("day", "outside_week")
        tasks = tasks.filter(due_date=day)
    paths = {"courier": "courier_id", "code": "task_code"}
    for key, path in paths.items():
        if query.get(key) is not None:
            tasks = tasks.filter(**{path: query[key]})
    if query.get("quadrant") is not None:
        tasks = tasks.filter(
            Q(point__block__quadrant_id=query["quadrant"])
            | Q(release_point__quadrant_id=query["quadrant"])
        )
    if query.get("center") is not None:
        tasks = tasks.filter(
            Q(point__block__quadrant__center_id=query["center"])
            | Q(release_point__quadrant__center_id=query["center"])
        )
    return tasks


def daily_target(organization: Organization, day: date) -> int:
    value = get_values_in_force(organization, local_midnight(organization, day)).get(
        "daily_task_target"
    )
    return DEFAULT_DAILY_TARGET if value is None else int(value)


def task_loads(tasks: QuerySet[ScheduledTask]) -> dict[str | None, int]:
    annotated = cast("QuerySet[Any]", tasks)
    rows = (
        annotated.filter(is_completed=False)
        .order_by()
        .values("courier_id")
        .annotate(load=Count("id"))
    )
    return {str(row["courier_id"]) if row["courier_id"] else None: row["load"] for row in rows}


def task_rows(tasks: Iterable[ScheduledTask], loads: dict[str | None, int]) -> list[dict[str, Any]]:
    rows = []
    targets: dict[date, int] = {}  # one rule read per due day, not per row
    for task in tasks:
        courier = str(task.courier_id) if task.courier_id else None
        if task.due_date not in targets:
            targets[task.due_date] = daily_target(task.organization, task.due_date)
        quadrant = task.quadrant
        rows.append(
            {
                "id": str(task.pk),
                "code": task.code,
                "point": None if task.point_id is None else str(task.point_id),
                "organization_id": str(task.organization_id),
                "center_id": str(quadrant.center_id),
                "quadrant_id": str(quadrant.pk),
                "action": task.action,
                "date": task.due_date.isoformat(),
                "courier": courier,
                "revision": task.owner_revision,
                "load": loads.get(courier, 0),
                "target": targets[task.due_date],
                "source": task.source,
                "origin": str(task.origin) if task.origin else None,
                "protocol": task.protocol,
                "category": task.risk_category,
                "is_completed": task.is_completed,
                "blockers": [] if courier else [{"code": "unassigned"}],
                **_release_point_fields(task),
            }
        )
    return rows


def _release_point_fields(task: ScheduledTask) -> dict[str, Any]:
    """Only release tasks carry their release point; place/check rows keep their old shape."""
    if task.release_point_id is None:
        return {}
    return {
        "release_point_id": str(task.release_point_id),
        "release_point_code": task.release_point.code,  # type: ignore[union-attr]
        "location": task.release_point_version.location,  # type: ignore[union-attr]
    }


def assignment_rows(membership: Membership, query: dict[str, Any]) -> list[dict[str, Any]]:
    validate_filters(membership, query, SCHEDULE_READ)
    quadrants = visible_quadrants(membership, SCHEDULE_READ).order_by("code", "pk")
    for key, path in {"quadrant": "pk", "center": "center_id", "code": "code"}.items():
        if query.get(key) is not None:
            quadrants = quadrants.filter(**{path: query[key]})
    instant = timezone.now()
    day = instant.astimezone(ZoneInfo(membership.organization.timezone)).date()
    loads = task_loads(task_query(membership, week_start(membership.organization, day)))
    listed = list(quadrants)
    current = current_assignments(membership.organization, listed, instant)
    target = daily_target(membership.organization, day)  # one rule read for the whole page
    rows = []
    for quadrant in listed:
        assignment = current.get(quadrant.pk)
        courier = str(assignment.courier_id) if assignment and assignment.courier_id else None
        if query.get("courier") and courier != str(query["courier"]):
            continue
        rows.append(
            {
                "quadrant": str(quadrant.pk),
                "code": quadrant.code,
                "center_id": str(quadrant.center_id),
                "courier": courier,
                "revision": assignment.version if assignment else 0,
                "assignment_version": str(assignment.pk) if assignment else None,
                "load": loads.get(courier, 0),
                "target": target,
                "blockers": [] if courier else [{"code": "unassigned"}],
            }
        )
    return rows


def assignment_history(
    membership: Membership, query: dict[str, Any]
) -> QuerySet[AssignmentVersion]:
    """Scoped assignment versions, newest first, each with the courier it replaced.

    A courier matches the versions that gave them a quadrant or took it away; an unknown or
    foreign courier is an empty history, while a quadrant or center out of scope is 404.
    """
    validate_filters(
        membership, {key: query.get(key) for key in ("quadrant", "center")}, SCHEDULE_READ
    )
    previous = AssignmentVersion.objects.filter(
        quadrant_id=OuterRef("quadrant_id"), version=OuterRef("version") - 1
    ).values("courier_id")[:1]
    versions = filter_by_effective_scope(
        AssignmentVersion.objects.filter(organization=membership.organization)
        .select_related("quadrant")
        .annotate(previous_courier_id=Subquery(previous)),
        membership,
        SCHEDULE_READ,
    )
    for key, path in {"quadrant": "quadrant_id", "center": "quadrant__center_id"}.items():
        if query.get(key) is not None:
            versions = versions.filter(**{path: query[key]})
    if (courier := query.get("courier")) is not None:
        versions = versions.filter(Q(courier_id=courier) | Q(previous_courier_id=courier))
    return cast("QuerySet[AssignmentVersion]", versions.order_by("-valid_from", "-version", "id"))


def courier_current_rows(
    courier: Membership, start: date, ctx: ProducerContext | None = None
) -> dict[str, list[dict[str, Any]]]:
    """Use the captured producer grants without re-reading membership/profile scopes."""
    scope = ctx.scope if ctx else effective_scope(courier)
    permission = ctx.permission if ctx else "field_event.sync"
    instant = ctx.now if ctx else timezone.now()
    quadrants = [
        quadrant
        for quadrant in Quadrant.objects.filter(organization=courier.organization).order_by(
            "code", "pk"
        )
        if scope.allows(permission, str(quadrant.center_id), str(quadrant.pk))
    ]
    start = week_start(courier.organization, start)
    assignments = []
    for quadrant in quadrants:
        assignment = assignment_at(quadrant, instant)
        if assignment and assignment.courier_id == courier.user_id:
            assignments.append(
                {
                    "id": str(quadrant.pk),
                    "kind": "quadrant_assignment",
                    "organization_id": str(courier.organization_id),
                    "center_id": str(quadrant.center_id),
                    "quadrant_id": str(quadrant.pk),
                    "revision": assignment.version,
                    "courier": str(courier.user_id),
                }
            )
    return {"assignments": assignments, "tasks": _courier_task_rows(courier, start, quadrants)}


def _courier_task_rows(
    courier: Membership, start: date, quadrants: list[Quadrant]
) -> list[dict[str, Any]]:
    """The cursor covers future upserts too; project each owned task at its own epi week."""
    owners = TaskOwnership.objects.filter(task=OuterRef("pk")).order_by("-revision")
    quadrant_ids = [quadrant.pk for quadrant in quadrants]
    tasks = (
        cast(
            "QuerySet[Any]",
            ScheduledTask.objects.filter(
                organization=courier.organization,
                due_date__gte=start,
            ).filter(
                Q(point__block__quadrant_id__in=quadrant_ids)
                | Q(release_point__quadrant_id__in=quadrant_ids)
            ),
        )
        # Legacy release tasks on sampling points stay readable to planners but never reach a phone.
        .exclude(action="release", release_point__isnull=True)
        .annotate(current_courier=Subquery(owners.values("courier_id")[:1]))
        .filter(current_courier=courier.user_id)
    )
    weeks = sorted(
        {week_start(courier.organization, day) for day in tasks.values_list("due_date", flat=True)}
    )
    rows: list[dict[str, Any]] = []
    for task_start in weeks:
        projected = _task_projection(
            tasks.filter(
                due_date__gte=task_start,
                due_date__lt=task_start + timedelta(days=DAYS_PER_WEEK),
            ),
            courier.organization,
            task_start,
        )
        rows.extend(task_rows(projected, {}))
    return rows


def capture_day(point: SamplingPoint, event: EventEnvelope | FieldEvent) -> date:
    """The organization-local date a capture is attributed to."""
    return event.device_time.astimezone(ZoneInfo(point.organization.timezone)).date()


def _week_tasks_of(tasks: QuerySet[Any], start: date) -> QuerySet[Any]:
    return tasks.filter(due_date__gte=start, due_date__lt=start + timedelta(days=DAYS_PER_WEEK))


def _week_tasks(organization: Organization, start: date) -> QuerySet[Any]:
    return _week_tasks_of(ScheduledTask.objects.filter(organization=organization), start)


def completion_group(organization: Organization, tasks: Iterable[ScheduledTask]) -> list[Any]:
    """Tasks whose completion a change to `tasks` can move: same point/action in the epi week.

    A new task can take over a capture from an earlier sibling (#374), so publishers of new
    tasks feed this to `task_feed_rows`. One query per distinct epi week.
    """
    by_week: dict[date, list[ScheduledTask]] = {}
    for task in tasks:
        by_week.setdefault(week_start(organization, task.due_date), []).append(task)
    group: list[Any] = []
    for start, members in by_week.items():
        completing = [task for task in members if task.action in COMPLETING_ACTIONS]
        group.extend(task for task in members if task.action not in COMPLETING_ACTIONS)
        if completing:
            group.extend(
                _week_tasks(organization, start).filter(
                    point_id__in={task.point_id for task in completing},
                    action__in={task.action for task in completing},
                )
            )
    return group


def completion_task_rows(
    point: SamplingPoint, event: EventEnvelope | FieldEvent
) -> list[dict[str, Any]]:
    """Project every same point/action task of the capture's epi week (see `_completing_captures`).

    Only one of them is completed by the capture, but a void or a later-created task can move
    completion between siblings, so the whole group is published. Current task owners are
    independent of the capturing courier or quadrant allocation; the fan-out publisher
    enforces each owner's captured paired download scope.
    """
    action = event.type.removeprefix("ovitrap.")
    if action == "remove":
        return remove_task_rows(point)
    start = week_start(point.organization, capture_day(point, event))
    tasks = _week_tasks(point.organization, start).filter(point=point, action=action)
    return task_rows(_task_projection(tasks, point.organization, start), {})


def remove_task_rows(point: SamplingPoint) -> list[dict[str, Any]]:
    """Every remove task of the point, each projected at its own epi week."""
    organization = point.organization
    tasks = ScheduledTask.objects.filter(organization=organization, point=point, action="remove")
    rows: list[dict[str, Any]] = []
    for start in sorted(
        {week_start(organization, day) for day in tasks.values_list("due_date", flat=True)}
    ):
        rows.extend(
            task_rows(_task_projection(_week_tasks_of(tasks, start), organization, start), {})
        )
    return rows
