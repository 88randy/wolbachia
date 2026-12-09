"""Immutable field effects and append-only corrections; all business rows are org-scoped."""

from typing import Any, ClassVar

from django.db import models

from core.models import ImmutableMixin, OrgScopedModel


class OvitrapRecord(ImmutableMixin, OrgScopedModel):
    event = models.OneToOneField(
        "field_sync.FieldEvent", on_delete=models.PROTECT, related_name="+"
    )

    class Meta(ImmutableMixin.Meta):
        abstract = True


class Ovitrap(OvitrapRecord):
    # Query annotations / pending-event projection state, never database columns.
    is_replaced: bool
    is_removed: bool
    replacement_event_id: str | None
    removal_event_id: str | None
    sampling_point_version: int | None
    reading_revision: int | None
    void_revision: int | None
    latest_check: dict[str, Any] | None
    latest_void: dict[str, Any] | None

    client_uuid = models.UUIDField(editable=False)
    # Short human code (OVT-0001) printed large on the label; typed by hand when the QR fails.
    # Taken from the pre-registered label of `client_uuid` or allocated at placement.
    code = models.CharField(max_length=50, editable=False)
    sampling_point = models.ForeignKey(
        "geography.SamplingPoint", on_delete=models.PROTECT, related_name="ovitraps"
    )
    point_version = models.ForeignKey(
        "geography.PointVersion", on_delete=models.PROTECT, related_name="+"
    )
    scope_center_lookup: ClassVar[str] = "sampling_point__block__quadrant__center_id"
    scope_quadrant_lookup: ClassVar[str] = "sampling_point__block__quadrant_id"

    class Meta(OvitrapRecord.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "id"], name="ovitraps_ovitrap_org_id_uniq"
            ),
            models.UniqueConstraint(
                fields=["organization", "client_uuid"], name="ovitrap_org_client_uuid"
            ),
            models.UniqueConstraint(fields=["organization", "code"], name="ovitraps_ovitrap_code"),
        ]


class OvitrapLabel(ImmutableMixin, OrgScopedModel):
    """A printed ovitrap sticker registered before the trap exists (QR `wbf:1:ovitrap:<uuid>`).

    Registering it up front gives the label its short code, so a courier can resolve the code
    offline from the downloaded pool of unplaced labels. Placing the trap later reuses both
    `client_uuid` and `code`. A label is unplaced while no `Ovitrap` carries its `client_uuid`.
    """

    client_uuid = models.UUIDField(editable=False)
    code = models.CharField(max_length=50, editable=False)

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "client_uuid"], name="ovitraps_label_client_uuid"
            ),
            models.UniqueConstraint(fields=["organization", "code"], name="ovitraps_label_code"),
        ]


class BagLabel(ImmutableMixin, OrgScopedModel):
    """A printed bag sticker registered before the bag exists (QR `wbf:1:bag:<id>`).

    `id` is what the QR carries; `code` (`B-0001`) is printed large and typed when the QR fails.
    A label is unused while no `Bag` points to it (`Bag.label`); the bag keeps its own row.
    """

    code = models.CharField(max_length=50, editable=False)

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "id"], name="ovitraps_baglabel_org_id_uniq"
            ),
            models.UniqueConstraint(fields=["organization", "code"], name="ovitraps_baglabel_code"),
        ]


class PlacementAttempt(OvitrapRecord):
    ovitrap = models.OneToOneField(Ovitrap, on_delete=models.PROTECT, related_name="placement")
    supply_refs = models.JSONField()
    evidence_ids = models.JSONField()
    evaluated_rules = models.JSONField()
    rule_version_ids = models.JSONField()


class OvitrapReading(OvitrapRecord):
    ovitrap = models.ForeignKey(Ovitrap, on_delete=models.PROTECT, related_name="readings")
    point_version = models.ForeignKey(
        "geography.PointVersion", on_delete=models.PROTECT, related_name="+"
    )
    finding = models.ForeignKey("catalogs.CatalogItem", on_delete=models.PROTECT, related_name="+")
    finding_code = models.CharField(max_length=64)
    finding_label = models.JSONField()
    other_text = models.TextField(blank=True)
    paddle_present = models.BooleanField()
    has_eggs = models.BooleanField(null=True)
    temperature_c = models.FloatField(null=True)
    humidity_pct = models.FloatField(null=True)
    paddle_type = models.ForeignKey(
        "catalogs.CatalogItem", on_delete=models.PROTECT, related_name="+", null=True
    )
    is_lagged = models.BooleanField()
    is_index_excluded = models.BooleanField()
    index_exclusion_reason = models.CharField(max_length=64, blank=True)
    epi_week = models.CharField(max_length=8)
    evaluated_rules = models.JSONField()
    rule_version_ids = models.JSONField()
    scope_center_lookup: ClassVar[str] = "ovitrap__sampling_point__block__quadrant__center_id"
    scope_quadrant_lookup: ClassVar[str] = "ovitrap__sampling_point__block__quadrant_id"

    class Meta(OvitrapRecord.Meta):
        indexes = [models.Index(fields=["organization", "ovitrap", "epi_week"])]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "id"], name="ovitraps_ovitrapreading_org_id_uniq"
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(paddle_present=False, has_eggs__isnull=True)
                    | models.Q(paddle_present=True, has_eggs__isnull=False)
                ),
                name="ovitrap_reading_conditional_eggs",
            ),
        ]


class Bag(OvitrapRecord):
    code = models.CharField(max_length=50)
    # Set when the bag came from a minted label (never changed: the row is insert-only).
    label = models.ForeignKey(
        BagLabel, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    reading = models.OneToOneField(OvitrapReading, on_delete=models.PROTECT, related_name="bag")
    collector = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    field_flags = models.JSONField()
    scope_center_lookup: ClassVar[str] = (
        "reading__ovitrap__sampling_point__block__quadrant__center_id"
    )
    scope_quadrant_lookup: ClassVar[str] = "reading__ovitrap__sampling_point__block__quadrant_id"

    class Meta(OvitrapRecord.Meta):
        constraints = [
            models.UniqueConstraint(fields=["organization", "id"], name="ovitraps_bag_org_id_uniq"),
            models.UniqueConstraint(fields=["organization", "code"], name="ovitrap_bag_org_code"),
            models.UniqueConstraint(fields=["label"], name="ovitrap_bag_label_uniq"),
        ]


class OvitrapVoid(OvitrapRecord):
    # The phone's `record.void` event; null for a supervisor's web void of a reading (#431).
    event = models.OneToOneField(  # type: ignore[assignment]  # nullable override of the base
        "field_sync.FieldEvent", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    target_event = models.OneToOneField(
        "field_sync.FieldEvent", on_delete=models.PROTECT, related_name="ovitrap_void"
    )
    reason = models.TextField()
    reason_code = models.CharField(max_length=64)


# Register package models under the existing ovitraps app; no new Django app.
from ovitraps.lifecycle.models import (  # noqa: E402, F401
    OvitrapIncidentLink,
    PhysicalOvitrapLineage,
    RelocationDecision,
    RelocationProposal,
    RemovalAttempt,
    RemovalResolution,
)
