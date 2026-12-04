"""Laboratory provenance from authorized samples, Bags and their retained facts."""

from discovery.timeline import EntrySource, RowSource, TimelineEntry, _entry
from field_sync.models import FieldEvent
from lab.independent_qa.services import publish_history_batch
from lab.models import (
    BagReceipt,
    EggCountAttempt,
    LabRejection,
    LabResultVoid,
    RecountAttempt,
    RecountResolution,
)
from lab.samples.models import SampleReceipt, WolbachiaResultAttempt, WolbachiaSample
from lab.selectors import reception_rows, result_rows
from ovitraps.models import Bag
from uploads.access import UploadActor


def sample_sources(record: WolbachiaSample) -> list[RowSource | EntrySource]:
    def received(row: SampleReceipt) -> TimelineEntry:
        return _entry("sample_receipt", row, "sample.receive", row.created_at, row.created_by)

    def attempted(row: WolbachiaResultAttempt) -> TimelineEntry:
        return _entry(
            "sample_result_attempt",
            row,
            "sample.result",
            row.created_at,
            row.created_by,
            params={
                "revision": row.revision,
                "status": row.status,
                "result": row.result,
                "repeat_of": None if row.repeat_of_id is None else str(row.repeat_of_id),
            },
        )

    def voided(row: FieldEvent) -> TimelineEntry:
        return _entry(
            "sample_void",
            row,
            "record.void",
            row.voided_at,  # type: ignore[arg-type]
            row.voided_by,
            reason=row.void_reason or None,
            params={"reason_code": row.void_reason_code},
        )

    return [
        EntrySource(
            _entry("sample", record, "sample.collect", record.created_at, record.created_by)
        ),
        RowSource(
            "sample_receipt",
            SampleReceipt.objects.filter(
                organization_id=record.organization_id, sample=record
            ).select_related("created_by"),
            "created_at",
            received,
        ),
        RowSource(
            "sample_result_attempt",
            WolbachiaResultAttempt.objects.filter(
                organization_id=record.organization_id, sample=record
            ).select_related("created_by"),
            "created_at",
            attempted,
        ),
        RowSource(
            "sample_void",
            FieldEvent.objects.filter(
                organization_id=record.organization_id,
                pk=record.event_id,
                voided_at__isnull=False,
            ).select_related("voided_by"),
            "voided_at",
            voided,
        ),
    ]


def bag_sources(record: Bag, actor: UploadActor) -> list[RowSource]:
    counts = result_rows(actor, EggCountAttempt, {"include_voided": True}).filter(bag=record)
    rejections = result_rows(actor, LabRejection, {"include_voided": True}).filter(bag=record)

    def received(row: BagReceipt) -> TimelineEntry:
        return _entry(
            "bag_receipt",
            row,
            "bag.receive",
            row.created_at,
            row.created_by,
            params={"kind": row.kind},
        )

    def counted(row: EggCountAttempt) -> TimelineEntry:
        return _entry(
            "lab_count",
            row,
            "lab.count",
            row.created_at,
            row.created_by,
            params={"value": row.value, "ordinal": row.ordinal},
        )

    def rejected(row: LabRejection) -> TimelineEntry:
        return _entry(
            "lab_rejection",
            row,
            "lab.rejection",
            row.created_at,
            row.created_by,
            reason=row.reason,
        )

    def recounted(row: RecountAttempt) -> TimelineEntry:
        return _entry(
            "lab_recount",
            row,
            "lab.recount",
            row.created_at,
            row.created_by,
            params={
                "count_id": str(row.request.count_id),
                "request_id": str(row.request_id),
                "role": row.role,
                "value": row.value,
            },
        )

    def adjudicated(row: RecountResolution) -> TimelineEntry:
        selected = row.selected_count if row.selected_count is not None else row.selected_attempt
        return _entry(
            "lab_adjudication",
            row,
            "lab.adjudication",
            row.created_at,
            row.created_by,
            params={
                "count_id": str(row.request.count_id),
                "request_id": str(row.request_id),
                "value": None if selected is None else selected.value,
            },
        )

    def result_voided(row: LabResultVoid) -> TimelineEntry:
        is_count = row.count_id is not None
        target = (
            {"count_id": str(row.count_id)} if is_count else {"rejection_id": str(row.rejection_id)}
        )
        return _entry(
            "lab_count_void" if is_count else "lab_rejection_void",
            row,
            "record.void",
            row.created_at,
            row.created_by,
            reason=row.reason or None,
            params={**target, "reason_code": row.reason_code},
        )

    def source_voided(row: FieldEvent) -> TimelineEntry:
        return _entry(
            "bag_void",
            row,
            "record.void",
            row.voided_at,  # type: ignore[arg-type]
            row.voided_by,
            reason=row.void_reason or None,
            params={"reason_code": row.void_reason_code},
        )

    return [
        RowSource(
            "bag_receipt",
            reception_rows(actor, {}).filter(bag=record).select_related("created_by"),
            "created_at",
            received,
        ),
        RowSource("lab_count", counts.select_related("created_by"), "created_at", counted),
        RowSource("lab_rejection", rejections.select_related("created_by"), "created_at", rejected),
        RowSource(
            "lab_recount",
            RecountAttempt.objects.filter(
                organization_id=record.organization_id, request__count__in=counts
            ).select_related("created_by", "request"),
            "created_at",
            recounted,
        ),
        RowSource(
            "lab_adjudication",
            RecountResolution.objects.filter(
                organization_id=record.organization_id, request__count__in=counts
            ).select_related("created_by", "request", "selected_count", "selected_attempt"),
            "created_at",
            adjudicated,
        ),
        RowSource(
            "lab_count_void",
            LabResultVoid.objects.filter(
                organization_id=record.organization_id, count__in=counts
            ).select_related("created_by"),
            "created_at",
            result_voided,
        ),
        RowSource(
            "lab_rejection_void",
            LabResultVoid.objects.filter(
                organization_id=record.organization_id, rejection__in=rejections
            ).select_related("created_by"),
            "created_at",
            result_voided,
        ),
        RowSource(
            "bag_void",
            FieldEvent.objects.filter(
                organization_id=record.organization_id,
                pk=record.event_id,
                voided_at__isnull=False,
            ).select_related("voided_by"),
            "voided_at",
            source_voided,
        ),
    ]


def publish_bag_history(actor: UploadActor, entries: list[TimelineEntry]) -> None:
    """Use the Lab disclosure owner only for facts actually delivered on this page."""
    payloads = []
    for entry in entries:
        if entry["source_type"] == "lab_count":
            payloads.append({"kind": "lab_count", "count_id": entry["source_id"]})
        elif entry["source_type"] == "lab_count_void":
            payloads.append({"kind": "lab_void", "count_id": entry["params"]["count_id"]})
        elif entry["source_type"] in {"lab_recount", "lab_adjudication"}:
            payloads.append({"kind": entry["source_type"], "count_id": entry["params"]["count_id"]})
    publish_history_batch(actor, payloads)
