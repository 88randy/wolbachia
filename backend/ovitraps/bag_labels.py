"""Pre-registered bag labels: mint a batch, list the unused pool, bind one at `ovitrap.check`."""

from uuid import UUID

from django.db import transaction
from django.db.models import Exists, OuterRef, QuerySet

from accounts.models import User
from field_sync.exceptions import EventNeedsReview, EventRejected
from organizations.codes import BAG_LABEL_CODE, allocate_codes
from organizations.models import Organization
from ovitraps import codes
from ovitraps.models import Bag, BagLabel

MAX_MINT = 200
# Upper bound of the pool a phone downloads; the oldest unused labels come first.
MAX_POOL = 5000


def mint_bag_labels(organization: Organization, user: User, count: int) -> list[BagLabel]:
    """Register `count` labels with consecutive codes in one transaction.

    A code already carried by an existing bag (a hand-typed `B-0001`) is skipped, so a minted
    sticker can never collide with a bag that exists.
    """
    if not 1 <= count <= MAX_MINT:
        raise ValueError("count out of range")
    with transaction.atomic():
        free: list[str] = []
        while len(free) < count:
            batch = allocate_codes(organization, BAG_LABEL_CODE, count - len(free))
            taken = set(
                Bag.objects.filter(organization=organization, code__in=batch).values_list(
                    "code", flat=True
                )
            )
            free.extend(code for code in batch if code not in taken)
        return BagLabel.objects.bulk_create(
            [BagLabel(organization=organization, created_by=user, code=code) for code in free]
        )


def unused_bag_labels(organization: Organization) -> QuerySet[BagLabel]:
    bound = Bag.objects.filter(organization=organization, label_id=OuterRef("pk"))
    return (
        BagLabel.objects.filter(organization=organization)
        .filter(~Exists(bound))
        .order_by("created_at", "code")
    )


def resolve_bag_label(
    organization: Organization, code: str, label_id: UUID | None
) -> BagLabel | None:
    """The label an `ovitrap.check` binds, or None for a free-typed code of a bag without label.

    Call inside the writer's transaction, after the organization lock: it serializes two phones
    binding the same label, so the second one always sees the first one's bag.
    """
    if label_id is not None:
        label = BagLabel.objects.filter(organization=organization, id=label_id).first()
        if label is None:  # never minted, or minted by another organization (indistinguishable)
            raise EventRejected(codes.BAG_LABEL_UNKNOWN)
        if label.code != code:
            raise EventRejected(codes.BAG_LABEL_MISMATCH)
    else:
        label = BagLabel.objects.filter(organization=organization, code=code).first()
        if label is None:
            return None
    if Bag.objects.filter(label=label).exists():
        # Keep the paddle record: a supervisor decides which bag the sticker really belongs to.
        raise EventNeedsReview(codes.BAG_LABEL_USED)
    return label
