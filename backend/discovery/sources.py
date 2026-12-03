"""Registry of the record types that search, history and the home can reach.

Every type reuses the visibility rule of its own domain (`incidents.selectors.scoped_incidents`,
`lab.shipments.selectors.shipment_rows`, or the paired action/center/quadrant filter), so a
record that cannot be opened through its own API never appears here either.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from django.db.models import Exists, OuterRef, Q, QuerySet

from discovery.lab_timeline import publish_bag_history
from discovery.timeline import TimelineEntry
from geography.models import Quadrant, SamplingPoint
from geography.permissions import QUADRANT_READ
from incidents.permissions import INCIDENT_READ
from incidents.selectors import scoped_incidents
from inventory.access import scoped_inventory
from inventory.models import Location, Lot, SupplyType
from inventory.permissions import LOCATION_READ, LOT_READ, SUPPLY_READ
from inventory.transfers.models import Discrepancy
from inventory.transfers.permissions import DISCREPANCY_READ, TRANSFER_READ
from inventory.transfers.presentation import transfer_voided
from inventory.transfers.scope import visible_transfers
from lab.access import scoped_bags
from lab.pcr.models import PcrBatch, PcrBatchEvent
from lab.pcr.permissions import PCR_READ
from lab.permissions import COUNT_READ
from lab.samples.selectors import sample_rows
from lab.shipments.selectors import shipment_rows
from organizations.models import Center, Membership
from organizations.scope import EffectiveScope
from organizations.selectors import filter_by_scope
from releases.permissions import PERMIT_MANAGE, RELEASE_READ
from releases.selectors import scoped_permits, scoped_releases
from shifts.models import Motorcycle, Shift
from shifts.permissions import MOTORCYCLE_READ, SHIFT_READ
from shifts.validation import readable_shifts
from uploads.access import UploadActor

SHIPMENT_READ = "shipment.read"
SAMPLE_READ = "sample.read"
CENTER_READ = "center.read"


@dataclass(frozen=True)
class RecordSource:
    """A searchable type: its read permission, its visible rows and how a void is recognized.

    `rows(member, effective, codes)` applies the `codes` filter (a prefix search or one exact
    code) to the base rows before any visibility work that runs in Python, so a search never
    resolves records it cannot return.
    """

    type: str
    permission: str
    rows: Callable[[Membership, EffectiveScope, Q], QuerySet[Any]]
    voided: Q | None = None
    publish: Callable[[UploadActor, list[TimelineEntry]], None] | None = None


def _scoped(
    model: Any,  # noqa: ANN401
    permission: str,
) -> Callable[[Membership, EffectiveScope, Q], QuerySet[Any]]:
    def rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
        base = model.objects.filter(organization=member.organization)
        return filter_by_scope(base, effective, permission).filter(codes)

    return rows


def _incident_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    return scoped_incidents(member, INCIDENT_READ).filter(codes)


def _shipment_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    return shipment_rows(_actor(member), SHIPMENT_READ).filter(codes)


def _sample_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    return sample_rows(_actor(member), SAMPLE_READ).filter(codes).select_related("created_by")


def _bag_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    return scoped_bags(_actor(member), COUNT_READ).filter(codes)


def _actor(member: Membership) -> UploadActor:
    return UploadActor(member.user, member.organization)


def _shift_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    # Same chain as ShiftViewSet: the paired scope in SQL, then the exact whole-shift vector.
    # The code filter goes first: a partial-scope reader resolves only the matching shifts.
    base = filter_by_scope(
        Shift.objects.filter(organization=member.organization).filter(codes), effective, SHIFT_READ
    )
    return readable_shifts(_actor(member), base, SHIFT_READ)


def _inventory(
    model: Any,  # noqa: ANN401
    permission: str,
) -> Callable[[Membership, EffectiveScope, Q], QuerySet[Any]]:
    def rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
        return scoped_inventory(model.objects.filter(codes), _actor(member), permission)

    return rows


def _transfer_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    return visible_transfers(_actor(member), TRANSFER_READ).filter(codes)


def _discrepancy_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    # Same visibility as DiscrepancyViewSet (`discrepancy_rows`): through the readable transfers.
    return Discrepancy.objects.filter(
        codes,
        organization=member.organization,
        transfer__in=visible_transfers(_actor(member), DISCREPANCY_READ),
    )


def _permit_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    return scoped_permits(_actor(member), PERMIT_MANAGE).filter(codes)


def _release_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    return scoped_releases(_actor(member)).filter(codes)


def _pcr_rows(member: Membership, effective: EffectiveScope, codes: Q) -> QuerySet[Any]:
    # PcrBatchViewSet reads every batch of the organization with `pcr.read` (no center pairs).
    return PcrBatch.objects.filter(codes, organization=member.organization)


PCR_VOIDED = Q(Exists(PcrBatchEvent.objects.filter(batch_id=OuterRef("pk"), kind="void")))

SOURCES: tuple[RecordSource, ...] = (
    RecordSource("incident", INCIDENT_READ, _incident_rows, Q(state="voided")),
    RecordSource(
        "motorcycle",
        MOTORCYCLE_READ,
        _scoped(Motorcycle, MOTORCYCLE_READ),
        Q(voided_at__isnull=False),
    ),
    RecordSource("quadrant", QUADRANT_READ, _scoped(Quadrant, QUADRANT_READ)),
    RecordSource("sampling_point", QUADRANT_READ, _scoped(SamplingPoint, QUADRANT_READ)),
    RecordSource("shipment", SHIPMENT_READ, _shipment_rows, Q(void__isnull=False)),
    RecordSource("sample", SAMPLE_READ, _sample_rows, Q(event__voided_at__isnull=False)),
    RecordSource(
        "bag", COUNT_READ, _bag_rows, Q(event__voided_at__isnull=False), publish_bag_history
    ),
    RecordSource("shift", SHIFT_READ, _shift_rows),
    RecordSource("lot", LOT_READ, _inventory(Lot, LOT_READ)),
    RecordSource("supply", SUPPLY_READ, _inventory(SupplyType, SUPPLY_READ)),
    RecordSource("location", LOCATION_READ, _inventory(Location, LOCATION_READ)),
    RecordSource("transfer", TRANSFER_READ, _transfer_rows, transfer_voided()),
    RecordSource("discrepancy", DISCREPANCY_READ, _discrepancy_rows),
    RecordSource("permit", PERMIT_MANAGE, _permit_rows),
    RecordSource("release", RELEASE_READ, _release_rows),
    RecordSource("pcr", PCR_READ, _pcr_rows, PCR_VOIDED),
    RecordSource("center", CENTER_READ, _scoped(Center, CENTER_READ)),
)
SOURCE_BY_TYPE = {source.type: source for source in SOURCES}
RECORD_TYPES = tuple(SOURCE_BY_TYPE)
