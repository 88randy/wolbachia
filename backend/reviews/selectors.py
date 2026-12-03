from dataclasses import dataclass

from django.conf import settings
from django.db.models import Case, OuterRef, QuerySet, Subquery, Value, When
from django.db.models.functions import Coalesce

from accounts.models import User
from organizations.models import Organization
from reviews.models import ReviewDecision, ReviewItem


def list_review_items(organization: Organization, **filters: str) -> QuerySet[ReviewItem]:
    """The organization's review items, newest first, filtered by exact `kind`, `code` and/or
    `decision_state` (validated by `ReviewItemFilterSerializer`). `decision_state` is annotated in
    the same query from the item's only terminal decision (`ReviewDecision.decision_state`): none
    yet is `pending`."""
    terminal = ReviewDecision.objects.filter(
        organization=organization, review_item=OuterRef("pk"), is_terminal=True
    ).annotate(state=Case(When(kind="accept", then=Value("accepted")), default=Value("voided")))
    items: QuerySet[ReviewItem] = (
        ReviewItem.objects.for_org(organization)
        .annotate(decision_state=Coalesce(Subquery(terminal.values("state")[:1]), Value("pending")))
        .order_by("-created_at", "-id")
    )
    return items.filter(**filters)


@dataclass(frozen=True)
class ReviewPage:
    """One page of review items in inbox order and whether more follow."""

    items: list[ReviewItem]
    has_more: bool


def list_courier_reviews(
    organization: Organization, courier: User, after_sequence: int
) -> ReviewPage:
    """A courier's review items with `courier_sequence` above `after_sequence`, in that order
    (one page: `API_CURSOR_PAGE_SIZE`). Position is the sequence only, never a timestamp."""
    limit = settings.API_CURSOR_PAGE_SIZE
    items: QuerySet[ReviewItem] = (
        ReviewItem.objects.for_org(organization)
        .filter(courier=courier, courier_sequence__gt=after_sequence)
        .order_by("courier_sequence")
    )
    rows = list(items[: limit + 1])
    return ReviewPage(items=rows[:limit], has_more=len(rows) > limit)
