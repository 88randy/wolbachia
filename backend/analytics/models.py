"""Frozen weekly figures (#457): insert-only, so a published number outlives later voids."""

from django.db import models

from core.models import ImmutableMixin, OrgScopedModel


class MetricSnapshot(ImmutableMixin, OrgScopedModel):
    """One frozen figure of one metric, area and epi week; re-freezing appends revision + 1.

    `center`/`quadrant` null means the whole organization. `value` is null when the selector
    publishes none (zero denominator, or a larval metric the organization has not adopted).
    """

    scope_center_lookup = "center_id"
    scope_quadrant_lookup = "quadrant_id"

    metric = models.CharField(max_length=32)
    center = models.ForeignKey(
        "organizations.Center", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    quadrant = models.ForeignKey(
        "geography.Quadrant", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    epi_year = models.PositiveSmallIntegerField()
    epi_week = models.PositiveSmallIntegerField()
    epi_convention = models.CharField(max_length=8)
    numerator = models.PositiveIntegerField()
    denominator = models.PositiveIntegerField()
    exclusions = models.JSONField(default=dict)
    value = models.FloatField(null=True, blank=True)
    # Why `value` is null: zero_denominator | protocol_not_verified (the selector's own code); "" when set.
    reason = models.CharField(max_length=32, blank=True, default="")
    protocol_version = models.CharField(max_length=64)
    partial = models.BooleanField()
    cutoff = models.DateTimeField()
    revision = models.PositiveIntegerField()

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.CheckConstraint(
                condition=models.Q(created_by__isnull=False), name="analytics_metricsnapshot_author"
            ),
            models.CheckConstraint(
                condition=models.Q(revision__gte=1), name="analytics_metricsnapshot_revision"
            ),
            models.CheckConstraint(
                condition=models.Q(quadrant__isnull=True) | models.Q(center__isnull=False),
                name="analytics_metricsnapshot_quadrant_center",
            ),
            models.UniqueConstraint(
                fields=[
                    "organization",
                    "metric",
                    "center",
                    "quadrant",
                    "epi_year",
                    "epi_week",
                    "revision",
                ],
                nulls_distinct=False,
                name="analytics_metricsnapshot_key_revision",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "-epi_year", "-epi_week", "metric"]),
        ]
