"""Offline map extracts (#461): PMTiles header, file storage, publish/void and the map manifests.

A version is chosen per quadrant by its bounds, never by code: the current (latest non-voided)
version of the smallest extract whose bbox contains the quadrant's current geometry bbox.
File I/O never runs under SQL locks; a failed publication discards its unreferenced file.
"""

import hashlib
import logging
import os
import re
import struct
from collections.abc import Callable, Iterable
from contextlib import ExitStack
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import IO, Any
from uuid import UUID, uuid4

from django.conf import settings
from django.db import transaction
from django.db.models import OuterRef, QuerySet, Subquery
from django.utils import timezone
from rest_framework.exceptions import NotFound

from accounts.models import User
from core.exceptions import FieldValidationError
from core.snapshots import snapshot_hash
from core.void_reason import resolve_void_reason
from field_sync.producers import ProducerContext, filter_producer_rows
from field_sync.services import ChangeInput, FanoutScope, fanout_courier_changes
from geography.models import MapExtract, MapExtractVersion, Quadrant, QuadrantVersion
from organizations.models import Center, Organization

logger = logging.getLogger(__name__)

PMTILES_HEADER_BYTES = 127
PMTILES_VERSION = 3
CHUNK_BYTES = 1024 * 1024
# shortcut: one bounded size for every extract, raise it when a region needs more.
MAX_EXTRACT_BYTES = 1024 * 1024 * 1024
CODE_PATTERN = re.compile(r"[a-z0-9][a-z0-9-]{0,49}", re.ASCII)
BUNDLED_DIR = Path(__file__).resolve().parent / "map_data"
BUNDLED_KEY = re.compile(r"bundled/([a-z0-9][a-z0-9-]{0,49})\.pmtiles", re.ASCII)
STORED_KEY = re.compile(r"map/[0-9a-f]{32}\.pmtiles", re.ASCII)
# The committed dev/CI seed (#461): every organization starts with it; quadrants outside it get no row.
BUNDLED_EXTRACT = ("merida", "Mérida", "ODbL, OpenStreetMap contributors")
INVALID_FILE = "map_extract_invalid"


@dataclass(frozen=True)
class PMTilesHeader:
    bounds: list[float]
    min_zoom: int
    max_zoom: int


@dataclass(frozen=True)
class StoredExtract:
    key: str
    size_bytes: int
    sha256: str
    header: PMTilesHeader


def read_pmtiles_header(head: bytes) -> PMTilesHeader:
    """PMTiles v3 fixed header: zooms at byte 100, then min/max lon/lat as little-endian e7 ints."""
    if len(head) < PMTILES_HEADER_BYTES or head[:7] != b"PMTiles" or head[7] != PMTILES_VERSION:
        raise FieldValidationError("file", INVALID_FILE)
    min_zoom, max_zoom, *edges = struct.unpack_from("<BB4i", head, 100)
    west, south, east, north = (value / 10_000_000 for value in edges)
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90 and min_zoom <= max_zoom):
        raise FieldValidationError("file", INVALID_FILE)
    return PMTilesHeader([west, south, east, north], min_zoom, max_zoom)


def extract_path(key: str) -> Path:
    """Only the two key shapes we write resolve; anything else is a programming error."""
    if bundled := BUNDLED_KEY.fullmatch(key):
        return BUNDLED_DIR / f"{bundled.group(1)}.pmtiles"
    if STORED_KEY.fullmatch(key):
        root = Path(settings.UPLOADS_PRIVATE_ROOT).resolve()
        return root / key
    raise ValueError("Invalid map extract storage key.")


def store_extract(stream: IO[bytes]) -> StoredExtract:
    """Copy a complete, header-valid PMTiles file under a non-guessable key (atomic rename)."""
    key = f"map/{uuid4().hex}.pmtiles"
    target = extract_path(key)
    candidate = target.with_suffix(".part")
    size, digest, head = 0, hashlib.sha256(), b""
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        with candidate.open("xb") as output:
            while chunk := stream.read(CHUNK_BYTES):
                size += len(chunk)
                if size > MAX_EXTRACT_BYTES:
                    raise FieldValidationError(
                        "file", "map_extract_too_large", {"max_bytes": MAX_EXTRACT_BYTES}
                    )
                if len(head) < PMTILES_HEADER_BYTES:
                    head += chunk[: PMTILES_HEADER_BYTES - len(head)]
                digest.update(chunk)
                output.write(chunk)
        header = read_pmtiles_header(head)
        os.replace(candidate, target)
    finally:
        candidate.unlink(missing_ok=True)
    return StoredExtract(key, size, digest.hexdigest(), header)


def discard_extract(key: str) -> None:
    """Remove an unreferenced published candidate after its transaction failed."""
    if STORED_KEY.fullmatch(key) is None:
        return
    try:
        extract_path(key).unlink(missing_ok=True)
    except OSError:
        logger.warning("Unreferenced map extract cleanup failed.")


@cache
def _bundled_file(code: str) -> StoredExtract:
    """Hash once per process: the committed seed file never changes at runtime."""
    key = f"bundled/{code}.pmtiles"
    content = extract_path(key).read_bytes()
    return StoredExtract(
        key, len(content), hashlib.sha256(content).hexdigest(), read_pmtiles_header(content)
    )


def ensure_bundled_extract(organization: Organization) -> None:
    """Register the committed seed extract as v1 for an organization that has no extract yet."""
    code, name, licence = BUNDLED_EXTRACT
    with transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=organization.pk)
        if MapExtract.objects.filter(organization=organization).exists():
            return
        stored = _bundled_file(code)
        extract = MapExtract.objects.create(
            organization=organization, code=code, name=name, licence=licence
        )
        _append_version(extract, stored, None)


# Selection -------------------------------------------------------------------------------------


def current_extract_versions(organization: Organization) -> list[MapExtractVersion]:
    latest = (
        MapExtractVersion.objects.filter(extract=OuterRef("extract_id"), voided_at__isnull=True)
        .order_by("-version")
        .values("pk")[:1]
    )
    return list(
        MapExtractVersion.objects.filter(
            organization=organization, voided_at__isnull=True, pk=Subquery(latest)
        ).select_related("extract")
    )


def geometry_bbox(geometry: dict[str, Any]) -> tuple[float, float, float, float]:
    ring = geometry["coordinates"][0]
    lons, lats = [point[0] for point in ring], [point[1] for point in ring]
    return min(lons), min(lats), max(lons), max(lats)


def _contains(bounds: list[float], box: tuple[float, float, float, float]) -> bool:
    return (
        bounds[0] <= box[0] and bounds[1] <= box[1] and bounds[2] >= box[2] and bounds[3] >= box[3]
    )


def eligible_versions(
    versions: Iterable[MapExtractVersion], center_id: UUID | str | None
) -> list[MapExtractVersion]:
    """A center with a current extract of its own uses only those; otherwise the organization-wide."""
    pool = list(versions)
    own = [v for v in pool if center_id is not None and str(v.extract.center_id) == str(center_id)]
    return own or [v for v in pool if v.extract.center_id is None]


def covering_version(
    versions: Iterable[MapExtractVersion], geometry: dict[str, Any], center_id: UUID | str | None
) -> MapExtractVersion | None:
    """The smallest eligible extract containing the quadrant (#461), preferring its center's (#462)."""
    box = geometry_bbox(geometry)
    candidates = [
        version
        for version in eligible_versions(versions, center_id)
        if _contains(version.bounds, box)
    ]
    return min(
        candidates,
        key=lambda version: (
            (version.bounds[2] - version.bounds[0]) * (version.bounds[3] - version.bounds[1]),
            version.extract.code,
        ),
        default=None,
    )


def manifest_row(quadrant: Quadrant, version: MapExtractVersion | None) -> dict[str, Any]:
    """A covered quadrant names its exact file; an uncovered one is an unavailable (not ready) row."""
    row: dict[str, Any] = {
        "organization_id": str(quadrant.organization_id),
        "center_id": str(quadrant.center_id),
        "quadrant_id": str(quadrant.pk),
        "asset_id": "",
        "version": "",
        "sha256": "",
        "size_bytes": 0,
        "licensed": False,
    }
    if version is not None:
        row.update(
            asset_id=f"{version.extract.code}.pmtiles",
            version=str(version.version),
            sha256=version.sha256,
            size_bytes=version.size_bytes,
            licensed=bool(version.extract.licence.strip()),
        )
    return row


def latest_quadrant_versions(quadrants: QuerySet[Quadrant]) -> QuerySet[QuadrantVersion]:
    latest = (
        QuadrantVersion.objects.filter(quadrant=OuterRef("quadrant_id"))
        .order_by("-revision")
        .values("pk")[:1]
    )
    return (
        QuadrantVersion.objects.filter(quadrant__in=quadrants, pk=Subquery(latest))
        .select_related("quadrant")
        .order_by("quadrant_id")
    )


def build_map_manifests(ctx: ProducerContext) -> list[dict[str, Any]]:
    """Bootstrap: one row per scope quadrant covered by a current extract version (ADR 105)."""
    versions = current_extract_versions(ctx.organization)
    if not versions:
        return []
    quadrants = filter_producer_rows(Quadrant.objects.all(), ctx, ("center_id", "pk"))
    rows = []
    for current in latest_quadrant_versions(quadrants).filter(organization=ctx.organization):
        chosen = covering_version(versions, current.geometry, current.quadrant.center_id)
        if chosen is not None:
            rows.append(manifest_row(current.quadrant, chosen))
    return rows


def uncovered_quadrants(organization: Organization, center_id: UUID | str | None) -> list[Quadrant]:
    """Admin list (#462): quadrants whose current geometry no eligible extract contains."""
    versions = current_extract_versions(organization)
    quadrants = Quadrant.objects.filter(organization=organization)
    if center_id is not None:
        quadrants = quadrants.filter(center_id=center_id)
    return [
        current.quadrant
        for current in latest_quadrant_versions(quadrants)
        if covering_version(versions, current.geometry, current.quadrant.center_id) is None
    ]


def emit_map_manifest(
    quadrant_version: QuadrantVersion,
    emit: Callable[[ChangeInput], None],
    versions: list[MapExtractVersion] | None = None,
) -> None:
    """Change stream row for one quadrant; the caller holds the organization lock and its fanout."""
    current = (
        current_extract_versions(quadrant_version.quadrant.organization)
        if versions is None
        else versions
    )
    quadrant = quadrant_version.quadrant
    row = manifest_row(
        quadrant, covering_version(current, quadrant_version.geometry, quadrant.center_id)
    )
    emit(
        ChangeInput(
            kind="map_manifests",
            resource_type="map_manifest",
            resource_id=row["quadrant_id"],
            # A hash, not the extract version: a void moves the version back (2 -> 1).
            resource_version=snapshot_hash(
                {key: value for key, value in row.items() if key != "organization_id"}
            ),
            scope={"center_id": row["center_id"], "quadrant_id": row["quadrant_id"]},
            action="upsert",
            payload=row,
        )
    )


def _publish_affected(
    organization: Organization, bounds: list[list[float]], center_id: UUID | None
) -> None:
    """Fan out a new manifest to every quadrant whose choice can change.

    Those inside either bbox, plus every quadrant of the extract's center: its first or last
    current version switches the whole center between its own extracts and the organization's.
    """
    versions = current_extract_versions(organization)
    quadrants = Quadrant.objects.filter(organization=organization)
    affected = [
        current
        for current in latest_quadrant_versions(quadrants)
        if (center_id is not None and current.quadrant.center_id == center_id)
        or any(_contains(box, geometry_bbox(current.geometry)) for box in bounds)
    ]
    with ExitStack() as stack:
        for current in affected:
            quadrant = current.quadrant
            emit = stack.enter_context(
                fanout_courier_changes(FanoutScope(organization, quadrant.center_id, quadrant.pk))
            )
            emit_map_manifest(current, emit, versions)


# Writes ----------------------------------------------------------------------------------------


def _append_version(
    extract: MapExtract, stored: StoredExtract, author: User | None
) -> MapExtractVersion:
    last = extract.versions.order_by("-version").values_list("version", flat=True).first()
    return MapExtractVersion.objects.create(
        organization_id=extract.organization_id,
        extract=extract,
        version=(last or 0) + 1,
        sha256=stored.sha256,
        size_bytes=stored.size_bytes,
        bounds=stored.header.bounds,
        min_zoom=stored.header.min_zoom,
        max_zoom=stored.header.max_zoom,
        storage_key=stored.key,
        published_at=timezone.now(),
        created_by=author,
    )


@dataclass(frozen=True)
class ExtractLabel:
    code: str
    name: str = ""
    licence: str = ""
    center_code: str = ""


def register_extract(organization: Organization, label: ExtractLabel) -> MapExtract:
    """Return the organization's extract `label.code`, creating it on first publication.

    The center (#462) is fixed at creation: naming a different one later is refused.
    """
    if CODE_PATTERN.fullmatch(label.code) is None:
        raise FieldValidationError("code", "invalid_code")
    center = None
    if label.center_code:
        center = Center.objects.filter(organization=organization, code=label.center_code).first()
        if center is None:
            raise FieldValidationError("center", "not_found")
    with transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=organization.pk)
        extract = MapExtract.objects.filter(organization=organization, code=label.code).first()
        if extract is None:
            return MapExtract.objects.create(
                organization=organization,
                code=label.code,
                name=label.name or label.code,
                licence=label.licence.strip(),
                center=center,
            )
        if label.center_code and extract.center_id != center.pk:  # type: ignore[union-attr]
            raise FieldValidationError("center", "map_extract_center_immutable")
        return extract


def _locked_extract(organization: Organization, extract_id: UUID | str) -> MapExtract:
    Organization.objects.select_for_update(no_key=True).get(pk=organization.pk)
    extract = (
        MapExtract.objects.select_for_update()
        .filter(organization=organization, pk=extract_id)
        .first()
    )
    if extract is None:
        raise NotFound
    return extract


def _current(extract: MapExtract) -> MapExtractVersion | None:
    return extract.versions.filter(voided_at__isnull=True).order_by("-version").first()


@dataclass(frozen=True)
class ExtractUpload:
    organization: Organization
    extract_id: UUID | str
    stream: IO[bytes]
    author: User | None


def publish_extract_version(upload: ExtractUpload) -> MapExtractVersion:
    """Store the file, then append the next version and fan out the new manifests atomically."""
    organization = upload.organization
    stored = store_extract(upload.stream)
    try:
        with transaction.atomic():
            extract = _locked_extract(organization, upload.extract_id)
            previous = _current(extract)
            version = _append_version(extract, stored, upload.author)
            _publish_affected(
                organization,
                [version.bounds, *([previous.bounds] if previous else [])],
                extract.center_id,
            )
            return version
    except BaseException:
        discard_extract(stored.key)
        raise


@dataclass(frozen=True)
class ExtractVoid:
    organization: Organization
    actor: User
    extract_id: UUID | str
    version: int
    reason_code: str
    reason: str


def void_extract_version(request: ExtractVoid) -> MapExtractVersion:
    """Withdraw a bad version; when it was current, the previous one becomes current again."""
    resolved = resolve_void_reason(request.organization.pk, request.reason, request.reason_code)
    with transaction.atomic():
        extract = _locked_extract(request.organization, request.extract_id)
        target = extract.versions.select_for_update().filter(version=request.version).first()
        if target is None:
            raise NotFound
        if target.voided_at is not None:
            raise FieldValidationError("version", "map_extract_version_voided")
        was_current = _current(extract) == target
        target.voided_at = timezone.now()
        target.voided_by = request.actor
        target.void_reason = resolved.reason
        target.void_reason_code = resolved.code
        target.save(update_fields=["voided_at", "voided_by", "void_reason", "void_reason_code"])
        if was_current:
            restored = _current(extract)
            _publish_affected(
                request.organization,
                [target.bounds, *([restored.bounds] if restored else [])],
                extract.center_id,
            )
        return target


def servable_version(code: str, version: int, sha256: str | None) -> MapExtractVersion | None:
    """Public tiles: `sha256` disambiguates equal code/version numbers of different organizations."""
    rows = MapExtractVersion.objects.filter(
        extract__code=code, version=version, voided_at__isnull=True
    )
    if sha256:
        rows = rows.filter(sha256=sha256)
    candidates = list(rows.order_by("created_at")[:50])
    if len({row.sha256 for row in candidates}) != 1:
        return None
    return candidates[0]
