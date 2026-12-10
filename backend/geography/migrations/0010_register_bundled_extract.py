"""Register the committed `merida.pmtiles` as v1 of extract `merida` for every organization (#461).

Hash, size, bounds and zooms are read from the committed file itself (PMTiles v3 header), so
the manifest names its real bytes. Insert-only: the reverse removes nothing.
"""

import hashlib
import struct
from pathlib import Path

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.utils import timezone

FILE = Path(__file__).resolve().parent.parent / "map_data" / "merida.pmtiles"


def register_bundled_extract(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    Organization = apps.get_model("organizations", "Organization")
    MapExtract = apps.get_model("geography", "MapExtract")
    MapExtractVersion = apps.get_model("geography", "MapExtractVersion")
    organizations = Organization.objects.exclude(
        pk__in=MapExtract.objects.values("organization_id")
    )
    if not organizations.exists():
        return
    content = FILE.read_bytes()
    if content[:7] != b"PMTiles" or content[7] != 3:
        raise RuntimeError("The committed map extract is not a PMTiles v3 archive.")
    min_zoom, max_zoom, *edges = struct.unpack_from("<BB4i", content, 100)
    sha256 = hashlib.sha256(content).hexdigest()
    now = timezone.now()
    for organization in organizations:
        extract = MapExtract.objects.create(
            organization=organization,
            code="merida",
            name="Mérida",
            licence="ODbL, OpenStreetMap contributors",
        )
        MapExtractVersion.objects.create(
            organization=organization,
            extract=extract,
            version=1,
            sha256=sha256,
            size_bytes=len(content),
            bounds=[value / 10_000_000 for value in edges],
            min_zoom=min_zoom,
            max_zoom=max_zoom,
            storage_key="bundled/merida.pmtiles",
            published_at=now,
        )


class Migration(migrations.Migration):
    dependencies = [("geography", "0009_map_extracts")]

    operations = [migrations.RunPython(register_bundled_extract, migrations.RunPython.noop)]
