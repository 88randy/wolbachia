"""Action-paired real choices and advisory single-statement spendable stock."""

from decimal import Decimal
from typing import Any, cast
from uuid import UUID

from django.db.models import (
    DecimalField,
    Exists,
    F,
    OuterRef,
    Q,
    QuerySet,
    Subquery,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce
from django.db.models.lookups import IsNull
from django.http import Http404
from rest_framework.exceptions import PermissionDenied

from inventory.allocations.models import (
    OriginReleaseLine,
    ReleaseCancellationLine,
    SupplyReceiptLine,
)
from inventory.models import (
    QUANTITY_DIGITS,
    QUANTITY_PLACES,
    Location,
    LocationVersion,
    LotVersion,
    StockMovement,
)
from inventory.policy import LotSafety
from inventory.selectors import current_location, lot_safety_batch
from inventory.transfers.presentation import piece_ordinal_expression
from inventory.transfers.scope import allows_transfer_vector, paired_query
from inventory.transfers.stock import destination_safety_blocker
from organizations.scope import EffectiveScope, WorkScope, contains
from uploads.access import UploadActor, current_scope


def _action_scope(actor: UploadActor, action: str) -> tuple[EffectiveScope, str]:
    permission = f"transfer.{action}"
    scope = current_scope(actor)
    if (
        permission not in {"transfer.create", "transfer.dispatch"}
        or permission not in scope.permissions
    ):
        raise PermissionDenied
    return scope, permission


def _place_context(location: Location) -> dict[str, str | None]:
    return {
        "center_id": str(location.center_id),
        "quadrant_id": str(location.quadrant_id) if location.quadrant_id else None,
    }


def _locations(actor: UploadActor) -> QuerySet[Location]:
    versions = LocationVersion.objects.filter(location_id=OuterRef("pk"))
    return Location.objects.filter(
        Exists(versions), organization=actor.organization, center__is_active=True
    )


def preparation_locations(actor: UploadActor, values: dict[str, Any]) -> QuerySet[Any]:
    """Even the first endpoint must have a distinct counterpart in ONE action binding."""
    scope, permission = _action_scope(actor, values["action"])
    counterpart = None
    if "counterpart" in values:
        counterpart = _locations(actor).filter(pk=values["counterpart"]).first()
        if counterpart is None or not allows_transfer_vector(
            scope, permission, [_place_context(counterpart)]
        ):
            raise Http404
    query = _locations(actor)
    allowed = Q(pk__in=[])
    for codes, grant in scope.grants:
        if permission not in codes or (
            counterpart is not None and not _contains_place(grant, counterpart)
        ):
            continue
        match = paired_query(grant, "center_id", "quadrant_id")
        partners = _locations(actor).filter(match).exclude(pk=OuterRef("pk"))
        allowed |= match & Q(Exists(partners))
    query = query.filter(allowed)
    if counterpart is not None:
        query = query.exclude(pk=counterpart.pk)
    return _location_labels(query, values.get("search", ""))


def _contains_place(grant: WorkScope, location: Location) -> bool:
    return contains(grant["centers"], str(location.center_id)) and contains(
        grant["quadrants"], str(location.quadrant_id) if location.quadrant_id else None
    )


def _location_labels(query: QuerySet[Location], search: str) -> QuerySet[Any]:
    versions = LocationVersion.objects.filter(location_id=OuterRef("pk")).order_by("-revision")
    return (
        query.annotate(
            version_id=Subquery(versions.values("pk")[:1]),
            revision=Subquery(versions.values("revision")[:1]),
            name=Subquery(versions.values("name")[:1]),
        )
        .filter(Q(code__icontains=search) | Q(name__icontains=search))
        .order_by("code", "id")
        .values("id", "code", "name", "version_id", "revision")
    )


def stock_places(actor: UploadActor, values: dict[str, Any]) -> tuple[Location, Location]:
    scope, permission = _action_scope(actor, values["action"])
    places = {
        row.pk: row
        for row in _locations(actor)
        .select_related("center")
        .filter(pk__in=[values["origin"], values["destination"]])
    }
    origin, destination = places.get(values["origin"]), places.get(values["destination"])
    if origin is None or destination is None or origin.pk == destination.pk:
        raise Http404
    if not allows_transfer_vector(
        scope, permission, [_place_context(origin), _place_context(destination)]
    ):
        raise Http404
    return origin, destination


def _same_piece(path: str) -> Q:
    return Q(**{path: OuterRef("piece_id")}) | (
        Q(**{f"{path}__isnull": True}) & Q(IsNull(OuterRef("piece_id"), True))
    )


def _reservation_sum(actor: UploadActor, origin: Location, kind: str) -> Subquery:
    """The same released - cancelled - credited facts as allocations.stock.release_reservations."""
    models = {
        "released": OriginReleaseLine,
        "cancelled": ReleaseCancellationLine,
        "credited": SupplyReceiptLine,
    }
    prefix = "" if kind == "released" else "release_line__"
    rows = (
        models[kind]
        .objects.filter(
            organization=actor.organization,
            **{
                f"{prefix}line__lot_id": OuterRef("lot_id"),
                f"{prefix}line__unit_version_id": OuterRef("unit_version_id"),
                f"{prefix}release__version__assignment__origin_id": origin.pk,
            },
        )
        .filter(_same_piece(f"{prefix}line__piece_id"))
    )
    if kind == "credited":
        rows = rows.filter(receipt__event__void_audit__isnull=True)
    totals = rows.order_by().values(f"{prefix}line__lot_id").annotate(total=Sum("quantity"))
    return Subquery(totals.values("total")[:1])


def preparation_stock(
    actor: UploadActor,
    values: dict[str, Any],
    places: tuple[Location, Location] | None = None,
) -> QuerySet[Any]:
    """One statement observes signed quantity and all active uncredited reservations together."""
    origin, _destination = places or stock_places(actor, values)
    quantity = DecimalField(max_digits=QUANTITY_DIGITS, decimal_places=QUANTITY_PLACES)
    zero = Value(Decimal(0), output_field=quantity)
    query = StockMovement.objects.filter(organization=actor.organization, location=origin)
    search = values.get("search", "")
    query = query.filter(
        Q(lot__code__icontains=search)
        | Q(piece__egg_paddle__code__icontains=search)
        | Q(unit_version__label__icontains=search)
    )
    totals = (
        query.values(
            "organization_id",
            "lot_id",
            "lot__code",
            "piece_id",
            "piece__egg_paddle__code",
            "piece__created_at",
            "unit_version_id",
            "unit_version__unit",
            "unit_version__label",
            "unit_version__identity_kind",
        )
        .annotate(on_hand=Sum("quantity"))
        .filter(on_hand__gt=0)
    )
    totals = totals.annotate(
        **{
            f"_{kind}": Coalesce(_reservation_sum(actor, origin, kind), zero)
            for kind in ("released", "cancelled", "credited")
        }
    )
    projected = totals.annotate(
        piece_ordinal=piece_ordinal_expression(),
        available=F("on_hand") - F("_released") + F("_cancelled") + F("_credited"),
    ).order_by("lot__code", "piece_id", "unit_version_id")
    return cast(QuerySet[Any], projected)


def project_stock_choices(
    actor: UploadActor, rows: list[dict[str, Any]], places: tuple[Location, Location]
) -> list[dict[str, Any]]:
    """Only the bounded SQL page enters the shared safety batch; no per-choice queries."""
    origin, destination = places
    versions = list(
        LotVersion.objects.filter(
            organization=actor.organization, lot_id__in={row["lot_id"] for row in rows}
        )
        .select_related("lot__organization", "supply_version", "protocol", "initial_location")
        .order_by("lot_id", "-revision")
        .distinct("lot_id")
    )
    safety = lot_safety_batch(versions, origin)
    pins = (current_location(origin), current_location(destination))
    latest = {version.lot_id: version for version in versions}
    return [_stock_choice(row, latest[row["lot_id"]], (safety, pins)) for row in rows]


def _stock_choice(
    row: dict[str, Any],
    version: LotVersion,
    context: tuple[dict[UUID, LotSafety], tuple[LocationVersion, LocationVersion]],
) -> dict[str, Any]:
    safety, pins = context
    result = safety[version.pk]
    blockers = list(result.blocked_by)
    if result.status != "available" and not blockers:
        blockers.append("inventory_not_dispatchable")
    if row["available"] <= 0:
        blockers.append("transfer_insufficient_stock")
    destination_blocker = destination_safety_blocker(
        version.supply_version, pins[1].is_insecticide_free
    )
    if destination_blocker is not None:
        blockers.append(destination_blocker)
    return {
        "lot_id": row["lot_id"],
        "lot_code": row["lot__code"],
        "piece_id": row["piece_id"],
        "piece_code": row["piece__egg_paddle__code"],
        "piece_ordinal": row["piece_ordinal"],
        "unit_version_id": row["unit_version_id"],
        "unit": row["unit_version__unit"],
        "supply_label": row["unit_version__label"],
        "identity_kind": row["unit_version__identity_kind"],
        "lot_version_id": version.pk,
        "lot_revision": version.revision,
        "origin_version_id": pins[0].pk,
        "destination_version_id": pins[1].pk,
        "available": format(cast(Decimal, row["available"]).normalize(), "f"),
        "blocked_by": [{"code": code, "params": {}} for code in dict.fromkeys(blockers)],
    }
