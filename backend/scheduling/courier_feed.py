"""Scheduling projections and atomic courier feed writes; no device or external I/O."""

from collections.abc import Iterable, Mapping
from datetime import date
from typing import Any, cast
from uuid import UUID
from zoneinfo import ZoneInfo

from django.utils import timezone
from rest_framework import serializers

from accounts.models import Device, User
from core.snapshots import snapshot_hash
from field_sync.envelope import BatchContext, CourierContext, EventEnvelope
from field_sync.models import FieldEvent
from field_sync.producers import ProducerContext
from field_sync.services import (
    ChangeInput,
    FanoutPublisher,
    append_courier_change,
    lock_courier_batches,
)
from geography.models import SamplingPoint
from organizations.models import Membership, Organization
from scheduling.csv_import import SOURCES
from scheduling.models import AssignmentVersion, ScheduledTask
from scheduling.selectors import (
    capture_day,
    completion_task_rows,
    courier_current_rows,
    task_query,
    task_rows,
    week_start,
)

TASK_FIELDS = (
    "code",
    "point",
    "action",
    "date",
    "category",
    "source",
    "protocol",
    "target",
    "is_completed",
)
ROW_FIELDS = ("id", "quadrant_id", "courier", "revision")
SCOPE_FIELDS = ("organization_id", "center_id", "quadrant_id")
# Only release tasks carry these (#441); a release task's `point` is null.
RELEASE_POINT_FIELDS = ("release_point_id", "release_point_code", "location")


class AssignmentProducerSerializer(serializers.Serializer[Any]):
    """Explicit discriminated payload; metadata is checked upstream and never exposed."""

    id = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=("quadrant_assignment", "task"))
    quadrant_id = serializers.UUIDField()
    courier = serializers.UUIDField()
    revision = serializers.IntegerField(min_value=1)
    code = serializers.CharField(required=False)
    point = serializers.UUIDField(required=False, allow_null=True)
    release_point_id = serializers.UUIDField(required=False)
    release_point_code = serializers.CharField(required=False)
    location = serializers.ListField(
        child=serializers.FloatField(), min_length=2, max_length=2, required=False
    )
    action = serializers.ChoiceField(
        choices=("place", "check", "release", "remove"), required=False
    )
    date = serializers.DateField(required=False)
    category = serializers.ChoiceField(
        choices=("low", "medium", "high"), allow_null=True, required=False
    )
    source = serializers.ChoiceField(choices=sorted(SOURCES), allow_null=True, required=False)  # type: ignore[assignment]
    protocol = serializers.CharField(
        max_length=80, allow_blank=True, allow_null=True, required=False
    )
    target = serializers.IntegerField(min_value=1, required=False)
    is_completed = serializers.BooleanField(required=False)

    def to_internal_value(self, data: Any) -> dict[str, Any]:  # noqa: ANN401 -- DRF boundary
        if isinstance(data, dict) and set(data) - set(self.fields) - set(SCOPE_FIELDS):
            raise serializers.ValidationError("Unexpected scheduling producer fields.")
        return super().to_internal_value(data)

    def to_representation(self, instance: Any) -> dict[str, Any]:  # noqa: ANN401 -- DRF boundary
        row = super().to_representation(instance)
        if row["kind"] == "quadrant_assignment":
            return {key: value for key, value in row.items() if key not in TASK_FIELDS}
        return row

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        present = set(TASK_FIELDS) & attrs.keys()
        if attrs["kind"] == "task" and present != set(TASK_FIELDS):
            raise serializers.ValidationError("Task payload requires every task field.")
        if attrs["kind"] == "quadrant_assignment" and present:
            raise serializers.ValidationError("Quadrant assignment cannot carry task fields.")
        located = set(RELEASE_POINT_FIELDS) & attrs.keys()
        if located and located != set(RELEASE_POINT_FIELDS):
            raise serializers.ValidationError("Release point fields travel together.")
        if attrs["kind"] == "task" and (attrs.get("point") is None) != bool(located):
            raise serializers.ValidationError("A task has a sampling point or a release point.")
        return attrs


def build(ctx: ProducerContext) -> list[dict[str, Any]]:
    """Build this courier's allocations and all owned tasks from the current epi week onward."""
    member = (
        Membership.objects.select_related("organization", "user")
        .filter(
            organization=ctx.organization,
            user=ctx.user,
            is_active=True,
            user__is_active=True,
            organization__is_active=True,
        )
        .first()
    )
    if member is None:
        return []
    day = ctx.now.astimezone(ZoneInfo(ctx.organization.timezone)).date()
    rows = courier_current_rows(member, day, ctx)
    return [*rows["assignments"], *(task_payload(row) for row in rows["tasks"])]


def assignment_payload(assignment: AssignmentVersion) -> dict[str, Any]:
    """A quadrant has one stable phone identity across immutable assignment versions."""
    return {
        "id": str(assignment.quadrant_id),
        "kind": "quadrant_assignment",
        "organization_id": str(assignment.organization_id),
        "center_id": str(assignment.quadrant.center_id),
        "quadrant_id": str(assignment.quadrant_id),
        "courier": str(assignment.courier_id) if assignment.courier_id else None,
        "revision": assignment.version,
    }


def task_payload(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "kind": "task",
        **{key: row[key] for key in (*ROW_FIELDS, *TASK_FIELDS, *SCOPE_FIELDS)},
        **{key: row[key] for key in RELEASE_POINT_FIELDS if key in row},
    }


def _courier_batch(organization: Organization, user: User) -> BatchContext:
    # These producer APIs read only organization/user. A planning write has no sending
    # device: never invent one or acquire account/device locks beneath the planning lock.
    now = timezone.now()
    return BatchContext(
        organization=organization,
        user=user,
        device=cast(Device, None),
        sent_at=now,
        received_at=now,
    )


def lock_couriers(
    member: Membership, identifiers: Iterable[UUID | None]
) -> dict[UUID, BatchContext]:
    """Try-lock every affected courier in UUID order before domain writes/point locks."""
    users = User.objects.filter(pk__in={identifier for identifier in identifiers if identifier})
    batches = {}
    for user in users.order_by("pk"):
        batch = _courier_batch(member.organization, user)
        lock_courier_batches(batch)
        batches[user.pk] = batch
    return batches


def _change_input(row: dict[str, Any], action: str) -> ChangeInput:
    # Content versions also change when risk provenance changes without a new owner.
    payload = {
        key: value for key, value in row.items() if key not in {"organization_id", "center_id"}
    }
    return ChangeInput(
        kind="assignments",
        resource_type=row["kind"],
        resource_id=row["id"],
        resource_version=snapshot_hash(payload),
        scope={"center_id": row["center_id"], "quadrant_id": row["quadrant_id"]},
        action=action,
        payload=payload if action == "upsert" else {},
    )


def _append_change(batch: BatchContext | CourierContext, row: dict[str, Any], action: str) -> None:
    append_courier_change(batch, _change_input(row, action))


def emit_task_completion(
    point: SamplingPoint, event: EventEnvelope | FieldEvent, emit: FanoutPublisher
) -> None:
    """Publish to each current, authorized owner inside the effect's locked transaction.

    A validated capture's envelope precedes FieldEvent insertion, so include that pending
    effect explicitly: it completes the latest task due on or before its date, and the other
    tasks of that point/action epi week are republished with their stored state. Void receives
    the original stored event after its void marker and recomputes completion from remaining
    effects, never from the correcting event's date.
    """
    rows = completion_task_rows(point, event)
    completed: set[str] = set()
    if isinstance(event, EventEnvelope) and event.type == "ovitrap.remove":
        # A pending removal completes every remove task planned at the point, whatever its date.
        completed = {row["date"] for row in rows}
    elif isinstance(event, EventEnvelope):
        day = capture_day(point, event).isoformat()
        completed = {max((row["date"] for row in rows if row["date"] <= day), default="")}
    for row in rows:
        if row["courier"]:
            payload = task_payload(row)
            if row["date"] in completed:
                payload["is_completed"] = True
            emit(_change_input(payload, "upsert"), courier_id=UUID(row["courier"]))


def append_assignment_changes(
    batches: dict[UUID, BatchContext],
    assignment: AssignmentVersion,
    previous: AssignmentVersion | None,
) -> None:
    """Append allocation changes only; existing tasks keep their explicit ownership."""
    row = assignment_payload(assignment)
    if previous and previous.courier_id and previous.courier_id != assignment.courier_id:
        _append_change(batches[previous.courier_id], row, "remove")
    if assignment.courier_id:
        _append_change(batches[assignment.courier_id], row, "upsert")


def task_feed_rows(
    member: Membership, tasks: Iterable[ScheduledTask], permission: str
) -> list[dict[str, Any]]:
    """Resolve current owner/risk at each task's epi week, within the writer's scope."""
    by_week: dict[date, list[UUID]] = {}
    for task in tasks:
        by_week.setdefault(week_start(member.organization, task.due_date), []).append(task.pk)
    rows: list[dict[str, Any]] = []
    for start, identifiers in sorted(by_week.items()):
        current = task_query(member, start, permission).filter(pk__in=identifiers)
        rows.extend(task_payload(row) for row in task_rows(current, {}))
    return rows


def append_task_changes(
    batches: Mapping[UUID, BatchContext | CourierContext],
    rows: list[dict[str, Any]],
    previous: dict[str, UUID | None] | None = None,
) -> None:
    """Append a remove for a superseded owner and an upsert for each current owner."""
    for row in rows:
        if row["action"] == "release" and "release_point_id" not in row:
            continue  # a legacy release task on a sampling point is never published
        courier_id = UUID(row["courier"]) if row["courier"] else None
        old_owner = previous.get(row["id"]) if previous else None
        if old_owner and old_owner != courier_id:
            _append_change(batches[old_owner], row, "remove")
        if courier_id:
            _append_change(batches[courier_id], row, "upsert")
