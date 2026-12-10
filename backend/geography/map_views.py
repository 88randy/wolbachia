"""Initial map view per organization and per center (#462 S1).

`resolve_map_view` answers the view a client opens at, with this fallback chain:
the center's own view, the organization's view, the bounds of the quadrants (the center's,
else the organization's), the bounds of the current extracts (the center's, else the
organization-wide ones), else None (clients then show the whole world).
"""

import math
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from django.db import transaction

from accounts.models import User
from geography.map_extracts import (
    current_extract_versions,
    eligible_versions,
    geometry_bbox,
    latest_quadrant_versions,
)
from geography.models import MapViewVersion, Quadrant
from organizations.models import Center, Organization
from organizations.scope import EffectiveScope

MAX_ZOOM = 16
Bounds = list[float]


def home_center_id(scope: EffectiveScope) -> str | None:
    """The one center a scope is limited to, else None (several centers or all of them)."""
    ids: set[str] = set()
    for _codes, grant in scope.grants:
        centers = grant["centers"]
        if centers["mode"] == "all":
            return None
        if centers["mode"] == "selected":
            ids.update(str(identifier) for identifier in centers["ids"])
    return ids.pop() if len(ids) == 1 else None


def _union(boxes: list[Bounds]) -> Bounds | None:
    if not boxes:
        return None
    return [
        min(box[0] for box in boxes),
        min(box[1] for box in boxes),
        max(box[2] for box in boxes),
        max(box[3] for box in boxes),
    ]


def zoom_for(bounds: Bounds) -> float:
    """Whole zoom that shows the box on a typical screen (about three 256 px tiles wide)."""
    span = max(bounds[2] - bounds[0], bounds[3] - bounds[1], 1e-6)
    return float(max(1, min(MAX_ZOOM, math.floor(math.log2(360 / span)) + 1)))


def _view(row: MapViewVersion, source: str) -> dict[str, Any]:
    return {
        "longitude": row.longitude,
        "latitude": row.latitude,
        "zoom": row.zoom,
        "bounds": row.bounds,
        "source": source,
    }


def _derived(bounds: Bounds, source: str) -> dict[str, Any]:
    return {
        "longitude": (bounds[0] + bounds[2]) / 2,
        "latitude": (bounds[1] + bounds[3]) / 2,
        "zoom": zoom_for(bounds),
        "bounds": bounds,
        "source": source,
    }


def current_map_view(
    organization: Organization, center_id: UUID | str | None
) -> MapViewVersion | None:
    return (
        MapViewVersion.objects.filter(organization=organization, center_id=center_id)
        .order_by("-created_at")
        .first()
    )


def _quadrant_bounds(organization: Organization, center_id: UUID | str | None) -> Bounds | None:
    quadrants = Quadrant.objects.filter(organization=organization)
    if center_id is not None and quadrants.filter(center_id=center_id).exists():
        quadrants = quadrants.filter(center_id=center_id)
    return _union(
        [list(geometry_bbox(row.geometry)) for row in latest_quadrant_versions(quadrants)]
    )


def resolve_map_view(
    organization: Organization, center_id: UUID | str | None
) -> dict[str, Any] | None:
    """The view a client opens at; `source` says which link of the chain answered."""
    if center_id is not None and (own := current_map_view(organization, center_id)):
        return _view(own, "center")
    if shared := current_map_view(organization, None):
        return _view(shared, "organization")
    if quadrants := _quadrant_bounds(organization, center_id):
        return _derived(quadrants, "quadrants")
    versions = eligible_versions(current_extract_versions(organization), center_id)
    if extracts := _union([version.bounds for version in versions]):
        return _derived(extracts, "extract")
    return None


@dataclass(frozen=True)
class MapViewInput:
    organization: Organization
    author: User
    center_id: UUID | None
    longitude: float
    latitude: float
    zoom: float
    bounds: Bounds | None = None


def record_map_view(data: MapViewInput) -> MapViewVersion:
    """Append the next view; the center must be the organization's (404 otherwise)."""
    from rest_framework.exceptions import NotFound

    with transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=data.organization.pk)
        if (
            data.center_id is not None
            and not Center.objects.filter(
                organization=data.organization, pk=data.center_id
            ).exists()
        ):
            raise NotFound
        return MapViewVersion.objects.create(
            organization=data.organization,
            center_id=data.center_id,
            longitude=data.longitude,
            latitude=data.latitude,
            zoom=data.zoom,
            bounds=data.bounds,
            created_by=data.author,
        )
