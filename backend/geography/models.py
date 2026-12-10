"""Immutable identities and append-only published geography."""

from typing import ClassVar
from uuid import UUID

from django.db import models

from core.models import (
    ImmutableMixin,
    ImmutableQuerySet,
    OrgScopedModel,
    VoidableMixin,
    VoidableQuerySet,
)
from geography.measured import MeasuredGeometryMixin


class VoidableVersionQuerySet(ImmutableQuerySet, VoidableQuerySet):  # type: ignore[override]
    """Insert-only rows that can still be voided."""


class Quadrant(ImmutableMixin, OrgScopedModel):
    code = models.CharField(max_length=50)
    center = models.ForeignKey(
        "organizations.Center", on_delete=models.PROTECT, related_name="quadrants"
    )
    scope_quadrant_lookup: ClassVar[str] = "pk"

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "id"], name="geography_quadrant_org_id_uniq"
            ),
            models.UniqueConstraint(
                fields=["organization", "code"], name="geography_quadrant_org_code"
            ),
        ]

    @property
    def quadrant_id(self) -> UUID:
        return self.pk


class QuadrantVersion(MeasuredGeometryMixin, ImmutableMixin, OrgScopedModel):
    # Response metadata is computed under the same lock; never persisted.
    spacing_warnings: list[dict[str, object]]

    quadrant = models.ForeignKey(Quadrant, on_delete=models.PROTECT, related_name="versions")
    revision = models.PositiveIntegerField()
    effective_from = models.DateTimeField()

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["quadrant", "revision"], name="geography_quadrant_revision"
            )
        ]
        indexes = [models.Index(fields=["quadrant", "-effective_from"])]


class Block(ImmutableMixin, OrgScopedModel):
    quadrant = models.ForeignKey(Quadrant, on_delete=models.PROTECT, related_name="blocks")
    code = models.CharField(max_length=50)
    scope_center_lookup: ClassVar[str] = "quadrant__center_id"
    scope_quadrant_lookup: ClassVar[str] = "quadrant_id"

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "id"], name="geography_block_org_id_uniq"
            ),
            models.UniqueConstraint(
                fields=["organization", "code"], name="geography_block_org_code"
            ),
        ]

    @property
    def center_id(self) -> UUID:
        return self.quadrant.center_id


class BlockVersion(MeasuredGeometryMixin, ImmutableMixin, OrgScopedModel):
    block = models.ForeignKey(Block, on_delete=models.PROTECT, related_name="versions")
    revision = models.PositiveIntegerField()
    effective_from = models.DateTimeField()

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(fields=["block", "revision"], name="geography_block_revision")
        ]
        indexes = [models.Index(fields=["block", "-effective_from"])]


class SamplingPoint(ImmutableMixin, OrgScopedModel):
    block = models.ForeignKey(Block, on_delete=models.PROTECT, related_name="sampling_points")
    code = models.CharField(max_length=50)
    scope_center_lookup: ClassVar[str] = "block__quadrant__center_id"
    scope_quadrant_lookup: ClassVar[str] = "block__quadrant_id"

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "id"], name="geography_samplingpoint_org_id_uniq"
            ),
            models.UniqueConstraint(
                fields=["organization", "code"], name="geography_point_org_code"
            ),
        ]

    @property
    def center_id(self) -> UUID:
        return self.block.quadrant.center_id

    @property
    def quadrant_id(self) -> UUID:
        return self.block.quadrant_id


class PointVersion(ImmutableMixin, OrgScopedModel):
    point = models.ForeignKey(SamplingPoint, on_delete=models.PROTECT, related_name="versions")
    location = models.JSONField()
    version = models.PositiveIntegerField()
    effective_from = models.DateTimeField()
    is_retired = models.BooleanField(default=False)

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "id"], name="geography_pointversion_org_id_uniq"
            ),
            models.UniqueConstraint(fields=["point", "version"], name="geography_point_version"),
        ]
        indexes = [models.Index(fields=["point", "-effective_from"])]


class ExcludedPointResolution(ImmutableMixin, OrgScopedModel):
    quadrant_version = models.ForeignKey(
        QuadrantVersion, on_delete=models.PROTECT, related_name="point_resolutions"
    )
    point = models.ForeignKey(SamplingPoint, on_delete=models.PROTECT, related_name="resolutions")
    point_version = models.ForeignKey(PointVersion, on_delete=models.PROTECT, related_name="+")
    decision = models.CharField(
        max_length=6, choices=[("keep", "keep"), ("move", "move"), ("remove", "remove")]
    )
    evidence = models.TextField()

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["quadrant_version", "point"], name="geography_resolution_point_once"
            )
        ]


class ReleasePoint(ImmutableMixin, OrgScopedModel):
    """Planned place inside a quadrant where couriers release (web map editor)."""

    quadrant = models.ForeignKey(Quadrant, on_delete=models.PROTECT, related_name="release_points")
    code = models.CharField(max_length=50)
    scope_center_lookup: ClassVar[str] = "quadrant__center_id"
    scope_quadrant_lookup: ClassVar[str] = "quadrant_id"

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "code"], name="geography_release_point_org_code"
            ),
            models.UniqueConstraint(
                fields=["organization", "id"], name="geography_releasepoint_org_id_uniq"
            ),
        ]

    @property
    def center_id(self) -> UUID:
        return self.quadrant.center_id


class ReleasePointVersion(ImmutableMixin, OrgScopedModel):
    point = models.ForeignKey(ReleasePoint, on_delete=models.PROTECT, related_name="versions")
    location = models.JSONField()
    version = models.PositiveIntegerField()
    effective_from = models.DateTimeField()

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["point", "version"], name="geography_release_point_version"
            ),
            models.UniqueConstraint(
                fields=["organization", "point", "id"],
                name="geography_releaseversion_org_point_id_uniq",
            ),
        ]


class MapExtract(ImmutableMixin, OrgScopedModel):
    """An offline vector-tile region (PMTiles) of one organization; its files are versions.

    The bootstrap picks a version by its bounds, never by `code` (#461). `center` (#462) is set
    when the extract is registered and never changes: an assigned extract serves only its center's
    quadrants; null means organization-wide (the fallback of a center with no extract of its own).
    """

    code = models.CharField(max_length=50)
    name = models.CharField(max_length=200)
    licence = models.CharField(max_length=200, blank=True)
    center = models.ForeignKey(
        "organizations.Center",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="map_extracts",
    )

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "code"], name="geography_mapextract_org_code"
            ),
        ]

    def __str__(self) -> str:
        return self.code


class MapViewVersion(ImmutableMixin, OrgScopedModel):
    """The initial map view of an organization (`center` null) or of one center (#462).

    Insert-only: the latest row per (organization, center) is current. `bounds` is an optional
    WGS84 `[west, south, east, north]`; `created_by` is the author.
    """

    center = models.ForeignKey(
        "organizations.Center",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="map_views",
    )
    longitude = models.FloatField()
    latitude = models.FloatField()
    zoom = models.FloatField()
    bounds = models.JSONField(null=True, blank=True)

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.CheckConstraint(
                condition=models.Q(longitude__gte=-180, longitude__lte=180)
                & models.Q(latitude__gte=-90, latitude__lte=90)
                & models.Q(zoom__gte=0, zoom__lte=22),
                name="geography_mapviewversion_ranges",
            ),
        ]
        indexes = [models.Index(fields=["organization", "center", "-created_at"])]


class MapExtractVersion(ImmutableMixin, VoidableMixin, OrgScopedModel):
    """One published PMTiles file. Insert-only; a void withdraws it and the previous one is current.

    `created_by` is the author (null only for the seed migration). `bounds` is the WGS84 bbox
    `[west, south, east, north]` read from the PMTiles header.
    """

    mutable_fields = frozenset({"voided_at", "voided_by", "void_reason", "void_reason_code"})

    extract = models.ForeignKey(MapExtract, on_delete=models.PROTECT, related_name="versions")
    version = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64)
    size_bytes = models.PositiveBigIntegerField()
    bounds = models.JSONField()
    min_zoom = models.PositiveSmallIntegerField()
    max_zoom = models.PositiveSmallIntegerField()
    storage_key = models.CharField(max_length=255)
    published_at = models.DateTimeField()

    objects = VoidableVersionQuerySet.as_manager()  # type: ignore[misc,assignment]

    class Meta(ImmutableMixin.Meta, VoidableMixin.Meta):
        constraints = [
            *VoidableMixin.Meta.constraints,
            models.UniqueConstraint(
                fields=["extract", "version"], name="geography_mapextract_version_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.extract_id}@{self.version}"


class QuadrantImport(ImmutableMixin, OrgScopedModel):
    """One validated GeoJSON upload for a center (#462 S2). Insert-only; applying is a fact row.

    `status` is the staging verdict (`validated` = every feature valid, else `failed`).
    `base_revision` is the organization geography revision the results were computed on;
    apply needs it unchanged. `feature_results` keeps each feature's outcome and, when its
    geometry is valid, the normalized Polygon that apply publishes. The file itself is not
    kept: its name, size and SHA-256 identify it.
    """

    STATUS_VALIDATED = "validated"
    STATUS_FAILED = "failed"

    center = models.ForeignKey(
        "organizations.Center", on_delete=models.PROTECT, related_name="quadrant_imports"
    )
    status = models.CharField(
        max_length=10,
        choices=[(STATUS_VALIDATED, STATUS_VALIDATED), (STATUS_FAILED, STATUS_FAILED)],
    )
    base_revision = models.PositiveIntegerField()
    source_name = models.CharField(max_length=255)
    source_sha256 = models.CharField(max_length=64)
    source_size_bytes = models.PositiveIntegerField()
    feature_results = models.JSONField()

    class Meta(ImmutableMixin.Meta):
        pass


class QuadrantImportApplication(ImmutableMixin, OrgScopedModel):
    """The single apply of an import: the exact QuadrantVersion ids it created, in feature order."""

    quadrant_import = models.OneToOneField(
        QuadrantImport, on_delete=models.PROTECT, related_name="application"
    )
    quadrant_version_ids = models.JSONField()


# Concrete B33 models share this app and its append-only migration history.
from geography.decisions.models import (  # noqa: E402, F401
    NextDayTask,
    QuadrantClosure,
    QuadrantClosureVoid,
    ThirdPartyIntervention,
    ThirdPartyInterventionBlock,
)
