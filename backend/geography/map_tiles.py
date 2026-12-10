"""Vector-tile extracts served by our own infrastructure (OSM tile policy).

Extracts are Protomaps basemap cuts (c) OpenStreetMap contributors, ODbL. The app downloads the
exact version its map manifest names and keeps it on the device, so no phone ever hits
tile.openstreetmap.org. They contain public map data only, so they need no session (#461).
"""

from typing import Any

from django.http import FileResponse, Http404
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.views import APIView

from geography.map_extracts import BUNDLED_DIR, extract_path, servable_version

# Legacy unversioned route of app builds before #461: the committed seed file only.
AVAILABLE_EXTRACTS = {"merida"}
SHA256_LENGTH = 64


class PublicTilesView(APIView):
    authentication_classes: list[Any] = []
    permission_classes = [AllowAny]
    throttle_classes: list[Any] = []


class MapTilesView(PublicTilesView):
    @extend_schema(exclude=True)
    def get(self, request: Request, name: str) -> FileResponse:
        if name not in AVAILABLE_EXTRACTS:
            raise Http404
        response = FileResponse(
            (BUNDLED_DIR / f"{name}.pmtiles").open("rb"),
            content_type="application/octet-stream",
        )
        response["Cache-Control"] = "public, max-age=86400"
        return response


class VersionedMapTilesView(PublicTilesView):
    """`GET /map-tiles/<code>/<version>.pmtiles[?sha256=]`: immutable bytes of one version."""

    @extend_schema(exclude=True)
    def get(self, request: Request, code: str, version: int) -> FileResponse:
        sha256 = request.query_params.get("sha256", "")
        if sha256 and len(sha256) != SHA256_LENGTH:
            raise Http404
        row = servable_version(code, version, sha256.lower() or None)
        if row is None:
            raise Http404
        try:
            stream = extract_path(row.storage_key).open("rb")
        except OSError as error:
            raise Http404 from error
        response = FileResponse(stream, content_type="application/octet-stream")
        response["Cache-Control"] = "public, max-age=31536000, immutable"
        response["ETag"] = f'"{row.sha256}"'
        return response
