"""Read-only retained identities and source facts; a label never grants custody."""

from typing import Any
from uuid import UUID

from django.contrib.postgres.expressions import ArraySubquery
from django.db.models import (
    BooleanField,
    Case,
    Count,
    Exists,
    ExpressionWrapper,
    F,
    OuterRef,
    Q,
    QuerySet,
    Subquery,
    TextField,
    Value,
    When,
)
from django.db.models.functions import Coalesce, JSONObject, NullIf

from catalogs.models import CatalogItem
from field_sync.models import FieldEvent
from inventory.exceptions import InventoryConflictError
from inventory.models import Piece
from inventory.transfers.models import (
    Transfer,
    TransferEvent,
    TransferLine,
    TransferSourceLink,
    TransferVoidAudit,
)
from ovitraps.qr import parse_code_qr, parse_qr
from reviews.models import ReviewDecision, ReviewSourceSnapshot


def piece_code(line: TransferLine) -> str | None:
    """Only an actual labelled EggPaddle supplies a Piece's human identity."""
    paddle = getattr(line.piece, "egg_paddle", None) if line.piece is not None else None
    return str(paddle.code) if paddle is not None else None


def piece_ordinal_expression(
    id_path: str = "piece_id", lot_path: str = "lot_id", created_path: str = "piece__created_at"
) -> Subquery:
    """A stable display ordinal within the immutable lot, never a physical label grammar."""
    older = Q(created_at__lt=OuterRef(created_path)) | Q(
        created_at=OuterRef(created_path), pk__lte=OuterRef(id_path)
    )
    pieces = (
        Piece.objects.filter(
            older,
            organization_id=OuterRef("organization_id"),
            lot_id=OuterRef(lot_path),
        )
        .order_by()
        .values("lot_id")
        .annotate(ordinal=Count("pk"))
        .values("ordinal")[:1]
    )
    return Subquery(pieces)


def _label_identity(code: str) -> tuple[str, UUID | str] | None:
    try:
        return parse_qr(code)
    except ValueError:
        try:
            return parse_code_qr(code)
        except ValueError:
            return None


def _matches_label(line: TransferLine, label: tuple[str, tuple[str, UUID | str] | None]) -> bool:
    code, identity = label
    actual_piece_code = piece_code(line)
    if identity is None:
        return code == line.lot.code or (
            actual_piece_code is not None and code == actual_piece_code
        )
    kind, value = identity
    return (kind == "lot" and value == line.lot_id) or (
        kind == "paddle" and actual_piece_code is not None and value == actual_piece_code
    )


def _match_projection(line: TransferLine) -> dict[str, Any]:
    return {
        "line_id": str(line.pk),
        "lot_code": line.lot.code,
        "piece_code": piece_code(line),
        "piece_ordinal": getattr(line, "piece_ordinal", None),
        "unit": line.unit_version.unit,
        "supply_label": line.unit_version.label,
        "quantity": format(line.quantity.normalize(), "f"),
    }


def resolve_manifest_code(transfer: Transfer, values: dict[str, Any]) -> dict[str, Any]:
    """Resolve only the already authorized manifest, preserving ambiguity and unknown opacity."""
    revision = getattr(transfer, "_current_revision", None)
    if revision is None:
        revision = max((event.revision for event in transfer.events.all()), default=0)
    if values["expected_revision"] != revision:
        raise InventoryConflictError("transfer_revision_conflict", revision)
    label = (values["code"], _label_identity(values["code"]))
    matches = [
        _match_projection(line)
        for line in sorted(transfer.lines.all(), key=lambda line: str(line.pk))
        if _matches_label(line, label)
    ]
    status = "unknown" if not matches else ("expected" if len(matches) == 1 else "ambiguous")
    return {"status": status, "revision": revision, "matches": matches}


def terminal_source_voids() -> QuerySet[ReviewDecision]:
    """Canonical terminal review voids count even when no custody event was materialized."""
    return ReviewDecision.objects.filter(is_terminal=True, kind="void")


def void_reason_label_annotations(code_path: str) -> dict[str, Subquery]:
    reasons = CatalogItem.objects.filter(
        organization_id=OuterRef("organization_id"),
        catalog__organization_id=OuterRef("organization_id"),
        catalog__slug="void-reason",
        code=OuterRef(code_path),
    )
    return {
        f"void_reason_label_{language}": Subquery(reasons.values(f"label_{language}")[:1])
        for language in ("es", "en")
    }


def _terminal_source_void(source: FieldEvent) -> ReviewDecision | None:
    review = getattr(source, "review_item", None)
    if review is None:
        return None
    retained = getattr(review, "_transfer_terminal_voids", None)
    if retained is not None:
        return retained[0] if retained else None
    return terminal_source_voids().filter(review_item=review).select_related("created_by").first()


def source_lifecycle(event: TransferEvent) -> dict[str, Any] | None:
    """Initial ingest status remains distinct from the canonical effective-source receipt."""
    link = getattr(event, "source_link", None)
    if link is None:
        return None
    source = link.source_event
    audit = getattr(event, "void_audit", None)
    receipt = getattr(source, "review_effect_receipt", None)
    terminal = _terminal_source_void(source)
    is_voided = source.voided_at is not None or audit is not None or terminal is not None
    is_applied = source.status == "accepted" or (
        receipt is not None and receipt.payload_sha256 == source.payload_sha256
    )
    author = getattr(source, "voided_by", None) or (
        terminal.created_by if terminal is not None else None
    )
    author_id = source.voided_by_id or (terminal.created_by_id if terminal is not None else None)
    return {
        "source_event_id": str(source.pk),
        "status": source.status,
        "code": source.status_code,
        "params": source.status_params,
        "is_effective": is_applied and not is_voided,
        "is_voided": is_voided,
        "voided_at": source.voided_at or (terminal.created_at if terminal is not None else None),
        "void_reason_code": source.void_reason_code,
        "void_reason_label_es": getattr(event, "void_reason_label_es", None),
        "void_reason_label_en": getattr(event, "void_reason_label_en", None),
        "void_reason": source.void_reason or (terminal.reason if terminal is not None else ""),
        "voided_by_id": str(author_id) if author_id else None,
        "voided_by_label": author.username if author is not None else None,
    }


def transfer_lifecycle(transfer: Transfer) -> str:
    """Source lifecycle is independent of the retained operational transfer phase."""
    events = list(transfer.events.all())
    sources = [*getattr(transfer, "_source_lifecycles", [])] + [
        source_lifecycle(event) for event in events
    ]
    if any(getattr(event, "void_audit", None) is not None for event in events) or any(
        source is not None and source["is_voided"] for source in sources
    ):
        return "voided"
    if getattr(transfer, "_pending_source_review", False) or any(
        source is not None and source["status"] == "in_review" and not source["is_effective"]
        for source in sources
    ):
        return "in_review"
    return "active"


def transfer_voided() -> Q:
    """SQL twin of `transfer_lifecycle(transfer) == "voided"`, for row filters such as search.

    A transfer is voided when one of its events carries a void audit, or when a linked or
    captured source event is voided (directly or by a terminal review void).
    """
    terminal = terminal_source_voids().filter(
        organization_id=OuterRef("organization_id"),
        review_item__field_event_id=OuterRef("source_event_id"),
    )
    source_voided = Q(source_event__voided_at__isnull=False) | Q(Exists(terminal))
    audited = TransferVoidAudit.objects.filter(target_event__transfer_id=OuterRef("pk"))
    linked = TransferSourceLink.objects.filter(event__transfer_id=OuterRef("pk")).filter(
        source_voided
    )
    captured = _captured_sources().filter(
        source_voided | Q(source_event__transfer_source_link__event__void_audit__isnull=False)
    )
    return Q(Exists(audited)) | Q(Exists(linked)) | Q(Exists(captured))


def _captured_sources() -> QuerySet[ReviewSourceSnapshot]:
    return ReviewSourceSnapshot.objects.filter(
        organization_id=OuterRef("organization_id"),
        resource_kind="transfer",
        resource_id=OuterRef("pk"),
        source_event__type__in=["transfer.dispatch", "transfer.receive"],
    )


def _source_lifecycles() -> ArraySubquery:
    terminal = terminal_source_voids().filter(
        organization_id=OuterRef("organization_id"),
        review_item__field_event_id=OuterRef("source_event_id"),
    )
    voided = (
        Q(source_event__voided_at__isnull=False)
        | Q(source_event__transfer_source_link__event__void_audit__isnull=False)
        | Q(Exists(terminal))
    )
    applied = Q(source_event__status="accepted") | Q(
        source_event__review_effect_receipt__payload_sha256=F("source_event__payload_sha256")
    )
    sources = (
        _captured_sources()
        .annotate(
            **void_reason_label_annotations("source_event__void_reason_code"),
            _is_voided=ExpressionWrapper(voided, output_field=BooleanField()),
            _is_effective=Case(
                When(applied & ~voided, then=Value(True)),
                default=Value(False),
                output_field=BooleanField(),
            ),
        )
        .annotate(
            projection=JSONObject(
                source_event_id=F("source_event_id"),
                status=F("source_event__status"),
                code=F("source_event__status_code"),
                params=F("source_event__status_params"),
                is_effective=F("_is_effective"),
                is_voided=F("_is_voided"),
                voided_at=Coalesce(
                    "source_event__voided_at", Subquery(terminal.values("created_at")[:1])
                ),
                void_reason_code=F("source_event__void_reason_code"),
                void_reason_label_es=F("void_reason_label_es"),
                void_reason_label_en=F("void_reason_label_en"),
                void_reason=Coalesce(
                    NullIf("source_event__void_reason", Value(""), output_field=TextField()),
                    Subquery(terminal.values("reason")[:1]),
                    Value(""),
                    output_field=TextField(),
                ),
                voided_by_id=Coalesce(
                    "source_event__voided_by_id", Subquery(terminal.values("created_by_id")[:1])
                ),
                voided_by_label=Coalesce(
                    "source_event__voided_by__username",
                    Subquery(terminal.values("created_by__username")[:1]),
                ),
            )
        )
        .order_by("source_event__server_received_at", "source_event_id")
        .values("projection")
    )
    return ArraySubquery(sources)


def transfer_lifecycle_annotations() -> dict[str, Any]:
    """Use the typed captured resource, never a client payload claiming a transfer UUID."""
    terminal_void = terminal_source_voids().filter(
        organization_id=OuterRef("organization_id"),
        review_item__field_event_id=OuterRef("source_event_id"),
    )
    pending = (
        _captured_sources()
        .filter(
            source_event__status="in_review",
            source_event__voided_at__isnull=True,
        )
        .exclude(
            source_event__review_effect_receipt__payload_sha256=F("source_event__payload_sha256")
        )
        .annotate(_terminal_void=Exists(terminal_void))
        .filter(_terminal_void=False)
    )
    return {"_pending_source_review": Exists(pending), "_source_lifecycles": _source_lifecycles()}
