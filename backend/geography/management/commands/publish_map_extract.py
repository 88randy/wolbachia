from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from core.exceptions import FieldValidationError
from field_sync.exceptions import SyncInProgressError
from geography.map_extracts import (
    ExtractLabel,
    ExtractUpload,
    publish_extract_version,
    register_extract,
)
from organizations.models import Organization


class Command(BaseCommand):
    help = (
        "Publish a PMTiles file as the next version of an organization's offline map extract "
        "(#461). Hash, size, bounds and zooms come from the file; the next bootstrap and sync "
        "name the new version. The extract is created on first use (--name, --licence)."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("--organization", required=True, help="Organization slug")
        parser.add_argument("--extract", required=True, help="Extract code, e.g. merida")
        parser.add_argument("--file", required=True, type=Path, help="PMTiles v3 file")
        parser.add_argument("--name", default="", help="Display name for a new extract")
        parser.add_argument("--licence", default="", help="Licence for a new extract")
        parser.add_argument(
            "--center",
            default="",
            help="Center code that the new extract serves (#462); omit for organization-wide",
        )

    def handle(self, *args: object, **options: Any) -> None:  # noqa: ANN401
        organization = Organization.objects.filter(slug=options["organization"]).first()
        if organization is None:
            raise CommandError(f"Organization '{options['organization']}' does not exist.")
        label = ExtractLabel(
            options["extract"], options["name"], options["licence"], options["center"]
        )
        try:
            extract = register_extract(organization, label)
        except FieldValidationError as error:
            raise CommandError(f"Rejected: {error.fields}") from error
        try:
            with options["file"].open("rb") as stream:
                version = publish_extract_version(
                    ExtractUpload(organization, extract.pk, stream, None)
                )
        except OSError as error:
            raise CommandError(f"Cannot read {options['file']}.") from error
        except FieldValidationError as error:
            raise CommandError(f"Rejected: {error.fields}") from error
        except SyncInProgressError as error:
            raise CommandError("A courier is syncing; run the command again.") from error
        self.stdout.write(
            f"Published {extract.code} v{version.version}: {version.size_bytes} bytes, "
            f"sha256 {version.sha256}, bounds {version.bounds}."
        )
        if not extract.licence:
            self.stdout.write(
                "Warning: the extract has no licence, so phones report it unlicensed."
            )
