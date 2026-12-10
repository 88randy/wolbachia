"""Bulk quadrant import (#462 S2): stage a GeoJSON FeatureCollection, then apply it whole.

Staging parses and validates every feature (geometry.py rules, codes, overlaps) and stores
one insert-only `QuadrantImport`; nothing else is written. Applying creates each Quadrant and
its first QuadrantVersion through `services.create_quadrant`, all or nothing, under the
organization geography lock, and only if no quadrant was published since staging.
"""

import hashlib
import json
from dataclasses import dataclass
from typing import Any
from uuid import UUID, uuid4

from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from rest_framework.exceptions import NotFound, PermissionDenied
from shapely import STRtree
from shapely.geometry import shape

from core.exceptions import FieldValidationError
from geography.exceptions import QuadrantImportNotApplicableError, QuadrantRevisionConflictError
from geography.geometry import validate_polygon
from geography.models import (
    Quadrant,
    QuadrantImport,
    QuadrantImportApplication,
    QuadrantVersion,
)
from geography.permissions import QUADRANT_PUBLISH
from geography.services import QuadrantCreation, _code, _organization_write, create_quadrant
from organizations.models import Center, Membership
from organizations.selectors import filter_by_scope
from organizations.services import effective_scope

# RFC 7946 removed `crs`; an explicit one must still name WGS84 longitude/latitude.
WGS84_CRS_NAMES = frozenset(
    {
        "urn:ogc:def:crs:OGC:1.3:CRS84",
        "urn:ogc:def:crs:OGC::CRS84",
        "urn:ogc:def:crs:EPSG::4326",
        "EPSG:4326",
    }
)
INTERIORS_INTERSECT = "T********"  # DE-9IM: shared edges and corners are not an overlap
VALID = "valid"
INVALID = "invalid"


@dataclass(frozen=True)
class ImportUpload:
    membership: Membership
    center: Center
    file: UploadedFile
    code_property: str = "code"


@dataclass(frozen=True)
class ImportApplication:
    membership: Membership
    import_id: UUID
    expected_revision: int


@dataclass(frozen=True)
class ExistingQuadrants:
    """Codes of every quadrant and (code, geometry) of each current version in the organization."""

    codes: set[str]
    geometries: list[tuple[str, dict[str, Any]]]


def geography_revision(organization_id: UUID) -> int:
    """Monotonic: QuadrantVersion rows are insert-only, and every quadrant write adds one."""
    return QuadrantVersion.objects.filter(organization_id=organization_id).count()


def _file_error(code: str, params: dict[str, Any] | None = None) -> FieldValidationError:
    return FieldValidationError("file", code, params)


def _too_large() -> FieldValidationError:
    return _file_error(
        "import_too_large",
        {
            "max_bytes": settings.QUADRANT_IMPORT_MAX_BYTES,
            "max_features": settings.QUADRANT_IMPORT_MAX_FEATURES,
        },
    )


def read_feature_collection(raw: bytes) -> list[object]:
    """Return the features of a WGS84 FeatureCollection, or raise a coded `file` error."""
    try:
        document = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, ValueError) as error:
        raise _file_error("import_format_invalid") from error
    if not isinstance(document, dict) or document.get("type") != "FeatureCollection":
        raise _file_error("import_format_invalid")
    features = document.get("features")
    if not isinstance(features, list):
        raise _file_error("import_format_invalid")
    crs = document.get("crs")
    if crs is not None:
        name = crs.get("properties", {}).get("name") if isinstance(crs, dict) else None
        if name not in WGS84_CRS_NAMES:
            raise _file_error("import_crs_unsupported")
    if not features:
        raise _file_error("import_empty")
    if len(features) > settings.QUADRANT_IMPORT_MAX_FEATURES:
        raise _too_large()
    return features


def _positions(rings: object) -> list[object]:
    if not isinstance(rings, list):
        return []
    return [position for ring in rings if isinstance(ring, list) for position in ring]


def feature_geometry(feature: object) -> tuple[dict[str, Any] | None, str | None]:
    """(normalized Polygon, None) or (None, error code) for one GeoJSON Feature."""
    geometry = feature.get("geometry") if isinstance(feature, dict) else None
    if not isinstance(feature, dict) or feature.get("type") != "Feature":
        return None, "geometry_invalid"
    if not isinstance(geometry, dict) or geometry.get("type") not in {"Polygon", "MultiPolygon"}:
        return None, "geometry_type_unsupported"
    rings = geometry.get("coordinates")
    if geometry["type"] == "MultiPolygon":
        if not isinstance(rings, list) or len(rings) != 1:
            return None, "geometry_multipart"  # a quadrant is one Polygon
        rings = rings[0]
    positions = _positions(rings)
    if any(isinstance(position, list) and len(position) > 2 for position in positions):  # noqa: PLR2004
        return None, "geometry_3d"
    longitudes = [
        position[0]
        for position in positions
        if isinstance(position, list)
        and position
        and isinstance(position[0], int | float)
        and not isinstance(position[0], bool)
    ]
    if longitudes and max(longitudes) - min(longitudes) > 180:  # noqa: PLR2004
        return None, "geometry_antimeridian"
    try:
        return validate_polygon({"type": "Polygon", "coordinates": rings}), None
    except (ValueError, TypeError):
        return None, "geometry_invalid"


def _feature_code(feature: object, code_property: str) -> str | None:
    properties = feature.get("properties") if isinstance(feature, dict) else None
    value = properties.get(code_property) if isinstance(properties, dict) else None
    if isinstance(value, bool) or not isinstance(value, str | int):
        return None
    try:
        return _code(str(value))
    except FieldValidationError:
        return None


def _current_geometries(organization_id: UUID) -> list[tuple[str, dict[str, Any]]]:
    """(code, geometry) of each quadrant's highest revision in the organization."""
    rows = (
        QuadrantVersion.objects.filter(organization_id=organization_id)
        .order_by("quadrant_id", "-revision")
        .distinct("quadrant_id")
        .values_list("quadrant__code", "geometry")
    )
    return list(rows)


def evaluate_features(
    features: list[object],
    code_property: str,
    existing: ExistingQuadrants,
) -> list[dict[str, Any]]:
    """Per-feature results; one error per feature: geometry, then code, then overlap."""
    results: list[dict[str, Any]] = []
    seen_codes: dict[str, int] = {}
    for index, feature in enumerate(features):
        geometry, error = feature_geometry(feature)
        code = _feature_code(feature, code_property)
        results.append(
            {
                "index": index,
                "code": code or "",
                "outcome": VALID,
                "error_code": None,
                "params": {},
                "geometry": geometry,
            }
        )
        if error is None and code is None:
            error = "quadrant_code_invalid"
        if error is None and code is not None:
            if code in existing.codes or code in seen_codes:
                error = "quadrant_code_duplicate"
            seen_codes.setdefault(code, index)
        if error is not None:
            results[-1].update(outcome=INVALID, error_code=error)
    _mark_overlaps(results, existing.geometries)
    return results


def _mark_overlaps(
    results: list[dict[str, Any]], existing: list[tuple[str, dict[str, Any]]]
) -> None:
    drawn = [row for row in results if row["geometry"] is not None]
    others = [(code, None, shape(geometry)) for code, geometry in existing] + [
        (row["code"], row["index"], shape(row["geometry"])) for row in drawn
    ]
    if not drawn or not others:
        return
    tree = STRtree([geometry for _code, _index, geometry in others])
    for row in drawn:
        polygon = shape(row["geometry"])
        hits = sorted(
            (others[int(position)] for position in tree.query(polygon, predicate="intersects")),
            key=lambda other: (other[1] is not None, other[1] or 0, other[0]),
        )
        for other_code, other_index, other_shape in hits:
            if other_index == row["index"] or not polygon.relate_pattern(
                other_shape, INTERIORS_INTERSECT
            ):
                continue
            if row["outcome"] == VALID:
                params: dict[str, Any] = {"other_code": other_code}
                if other_index is not None:
                    params["other_index"] = other_index
                row.update(outcome=INVALID, error_code="quadrant_overlap", params=params)
            break


def _read_upload(file: UploadedFile) -> bytes:
    if (file.size or 0) > settings.QUADRANT_IMPORT_MAX_BYTES:
        raise _too_large()
    raw = file.read(settings.QUADRANT_IMPORT_MAX_BYTES + 1)
    if len(raw) > settings.QUADRANT_IMPORT_MAX_BYTES:
        raise _too_large()
    return raw


def _publishable_center(membership: Membership, center: Center) -> Center:
    grant = effective_scope(membership)
    scoped = Center.objects.filter(
        pk=center.pk, organization_id=membership.organization_id, is_active=True
    ).first()
    # Same test as create_quadrant: the grant must cover a quadrant that does not exist yet.
    if scoped is None or not grant.allows(QUADRANT_PUBLISH, str(scoped.pk), str(uuid4())):
        raise NotFound
    return scoped


def stage_import(upload: ImportUpload) -> QuadrantImport:
    """Validate the file and store its per-feature results; never creates a quadrant."""
    membership = upload.membership
    if not effective_scope(membership).allows(QUADRANT_PUBLISH):
        raise PermissionDenied
    center = _publishable_center(membership, upload.center)
    raw = _read_upload(upload.file)
    features = read_feature_collection(raw)
    organization_id = membership.organization_id
    # Read the revision first: a write landing after it only makes apply refuse (409).
    revision = geography_revision(organization_id)
    existing = ExistingQuadrants(
        set(
            Quadrant.objects.filter(organization_id=organization_id).values_list("code", flat=True)
        ),
        _current_geometries(organization_id),
    )
    results = evaluate_features(features, upload.code_property, existing)
    valid = all(row["outcome"] == VALID for row in results)
    return QuadrantImport.objects.create(
        organization_id=organization_id,
        center=center,
        status=QuadrantImport.STATUS_VALIDATED if valid else QuadrantImport.STATUS_FAILED,
        base_revision=revision,
        source_name=(upload.file.name or "")[:255],
        source_sha256=hashlib.sha256(raw).hexdigest(),
        source_size_bytes=len(raw),
        feature_results=results,
        created_by=membership.user,
    )


def apply_import(change: ImportApplication) -> QuadrantImportApplication:
    """Create every quadrant of a valid import, or none (409 when anything changed)."""
    with _organization_write(change.membership) as member:
        grant = effective_scope(member)
        if not grant.allows(QUADRANT_PUBLISH):
            raise PermissionDenied
        staged = (
            filter_by_scope(
                QuadrantImport.objects.filter(organization_id=member.organization_id),
                grant,
                QUADRANT_PUBLISH,
            )
            .select_related("center")
            .filter(pk=change.import_id)
            .first()
        )
        if staged is None:
            raise NotFound
        applied = QuadrantImportApplication.objects.filter(quadrant_import=staged).exists()
        if applied or staged.status != QuadrantImport.STATUS_VALIDATED:
            raise QuadrantImportNotApplicableError
        current = geography_revision(member.organization_id)
        if change.expected_revision != staged.base_revision or current != staged.base_revision:
            raise QuadrantRevisionConflictError
        versions = [
            create_quadrant(staged.center, QuadrantCreation(member, row["code"], row["geometry"]))[
                1
            ]
            for row in staged.feature_results
        ]
        return QuadrantImportApplication.objects.create(
            organization_id=member.organization_id,
            quadrant_import=staged,
            quadrant_version_ids=[str(version.pk) for version in versions],
            created_by=member.user,
        )
