"""Holiday calendars (#462 S5): per-country sets kept by platform admins, plus organization overlays.

`dates` is a list of `{date, name_key, name}`: `name_key` is an i18n key (`holidays.name.<camelCase>`) for
seeded sets, `name` free text an admin typed for a local holiday; at least one of them is set.
"""

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from core.exceptions import PhysicalDeleteForbiddenError
from core.models import DELETE_FORBIDDEN_MESSAGE, ImmutableMixin


class HolidayCalendarVersion(ImmutableMixin, models.Model):
    """One revision of the holidays of a `year`, for a `country` OR an `organization`. Insert-only.

    The highest revision per scope and year is in force from its `created_at`; a correction is a
    new revision with its author. A country set has `organization` null; an overlay has `country`
    blank and adds local holidays to its organization's country set.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    country = models.CharField(max_length=2, blank=True, default="")
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    year = models.PositiveSmallIntegerField()
    revision = models.PositiveIntegerField()
    dates = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)
    # Null only for seeded rows.
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )

    class Meta(ImmutableMixin.Meta):
        ordering = ["country", "organization_id", "year", "-revision"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    (Q(organization__isnull=True) & Q(country__regex=r"^[A-Z]{2}$"))
                    | (Q(organization__isnull=False) & Q(country=""))
                ),
                name="holidays_version_one_scope",
            ),
            models.CheckConstraint(
                condition=Q(revision__gte=1) & Q(year__gte=2000) & Q(year__lte=2100),
                name="holidays_version_ranges",
            ),
            models.UniqueConstraint(
                fields=["country", "year", "revision"],
                condition=Q(organization__isnull=True),
                name="holidays_country_revision",
            ),
            models.UniqueConstraint(
                fields=["organization", "year", "revision"],
                condition=Q(organization__isnull=False),
                name="holidays_organization_revision",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.country or self.organization_id}:{self.year}:r{self.revision}"

    def delete(
        self, using: str | None = None, keep_parents: bool = False
    ) -> tuple[int, dict[str, int]]:
        raise PhysicalDeleteForbiddenError(DELETE_FORBIDDEN_MESSAGE)
