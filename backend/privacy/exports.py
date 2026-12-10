"""Official exports (W57): CSV/XLSX of releases, readings and lab results.

The personal-data column (`operator_rfc`; `operator_national_id` outside Mexico, #462) is filled only when a live, unrevoked data-transfer
authorization covers the recipient, purpose and exact row context; otherwise it is empty and the `note`
column says so. Every export leaves one access-log entry.
"""

import csv
import io
import zipfile
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any
from uuid import UUID
from xml.sax.saxutils import escape

from django.db.models import QuerySet

from accounts.models import Personnel
from accounts.national_ids import MX_RFC, type_for_country
from accounts.personnel_services import decrypt_stored, stored_national_id
from accounts.rfc_crypto import RfcEnvelope
from core.exceptions import FieldValidationError
from core.time import local_day_start, server_now
from lab.independent_qa.selectors import publishable_counts
from lab.independent_qa.services import (
    NumericPublication,
    numeric_read_transaction,
    publish_numeric_access_batch,
)
from lab.models import EggCountAttempt
from organizations.selectors import filter_by_effective_scope
from ovitraps.models import Bag, OvitrapReading
from privacy.models import NATIONAL_ID_GRANT, DataTransferAuthorization, ExportLog
from privacy.permissions import EXPORT_RUN
from releases.models import Release
from reviews.effect_receipts import effective_effects
from uploads.access import UploadActor

SYNC_MAX_ROWS = 10_000  # one response; more rows run as an ExportJob (ADR 212)
EXPORT_MAX_ROWS = 50_000  # absolute ceiling of a background job
NOTE_RFC_NOT_AUTHORIZED = "rfc_not_authorized"
RFC_COLUMN = "operator_rfc"
NATIONAL_ID_COLUMN = "operator_national_id"
NOTE_NATIONAL_ID_NOT_AUTHORIZED = "national_id_not_authorized"
NOTE_NATIONAL_ID_UNDEFINED = "national_id_undefined"
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")

_RELEASE_CENTER = "permit_version__permit__center_id"
_RELEASE_QUADRANT = "permit_version__permit__quadrant_id"
_READING_CENTER = "ovitrap__sampling_point__block__quadrant__center_id"
_READING_QUADRANT = "ovitrap__sampling_point__block__quadrant_id"


@dataclass(frozen=True)
class ExportRequest:
    dataset: str
    date_from: date
    date_to: date
    recipient_institution: str = ""
    include_voided: bool = False
    purpose: str = ""
    max_rows: int = SYNC_MAX_ROWS


class ExportTooLargeError(FieldValidationError):
    """More rows than one synchronous response carries; the caller may run it as a job."""


@dataclass(frozen=True)
class Dataset:
    columns: tuple[str, ...]
    rows: Callable[[UploadActor, ExportRequest, set[str] | None], list[dict[str, Any]]]


def _bounds(actor: UploadActor, date_from: date, date_to: date) -> tuple[datetime, datetime]:
    """Whole local days of the organization: the server zone is UTC, so `__date` would cut wrong."""
    zone = actor.organization.timezone
    return local_day_start(zone, date_from), local_day_start(zone, date_to + timedelta(days=1))


def _span(bounds: tuple[datetime, datetime], field: str) -> dict[str, Any]:
    return {f"{field}__gte": bounds[0], f"{field}__lt": bounds[1]}


def _selected_rows(rows: QuerySet[Any], identifiers: set[str] | None) -> QuerySet[Any]:
    return rows if identifiers is None else rows.filter(pk__in=identifiers)


def _releases(
    actor: UploadActor, request: ExportRequest, identifiers: set[str] | None
) -> list[dict[str, Any]]:
    rows: QuerySet[Any] = Release.objects.filter(
        organization=actor.organization,
        **_span(_bounds(actor, request.date_from, request.date_to), "device_time"),
    )
    rows = filter_by_effective_scope(rows, _membership(actor), EXPORT_RUN)
    rows = _selected_rows(rows, identifiers)
    return [
        {
            "id": str(r["id"]),
            "device_time": r["device_time"].isoformat(),
            "quantity": str(r["quantity"]),
            "quadrant_code": r["permit_version__permit__quadrant__code"],
            "_user": r["created_by_id"],
            "_center": r[_RELEASE_CENTER],
            "_quadrant": r[_RELEASE_QUADRANT],
        }
        for r in rows.order_by("device_time", "id").values(
            "id",
            "device_time",
            "quantity",
            "permit_version__permit__quadrant__code",
            "created_by_id",
            _RELEASE_CENTER,
            _RELEASE_QUADRANT,
        )[: request.max_rows + 1]
    ]


def _readings(
    actor: UploadActor, request: ExportRequest, identifiers: set[str] | None
) -> list[dict[str, Any]]:
    rows: QuerySet[Any] = OvitrapReading.objects.filter(
        organization=actor.organization,
        **_span(_bounds(actor, request.date_from, request.date_to), "created_at"),
    )
    rows = filter_by_effective_scope(rows, _membership(actor), EXPORT_RUN)
    rows = effective_effects(rows, "event", include_voided=request.include_voided)
    rows = _selected_rows(rows, identifiers)
    return [
        {
            "id": str(r["id"]),
            "recorded_at": r["created_at"].isoformat(),
            "epi_week": r["epi_week"],
            "finding_code": r["finding_code"],
            "paddle_present": r["paddle_present"],
            "has_eggs": "" if r["has_eggs"] is None else r["has_eggs"],
            "voided": r["event__voided_at"] is not None,
            "_user": r["created_by_id"],
            "_center": r[_READING_CENTER],
            "_quadrant": r[_READING_QUADRANT],
        }
        for r in rows.order_by("created_at", "id").values(
            "id",
            "created_at",
            "epi_week",
            "finding_code",
            "paddle_present",
            "has_eggs",
            "event__voided_at",
            "created_by_id",
            _READING_CENTER,
            _READING_QUADRANT,
        )[: request.max_rows + 1]
    ]


def _lab_results(
    actor: UploadActor, request: ExportRequest, identifiers: set[str] | None
) -> list[dict[str, Any]]:
    bags = filter_by_effective_scope(
        Bag.objects.filter(organization=actor.organization), _membership(actor), EXPORT_RUN
    )
    rows: QuerySet[Any] = EggCountAttempt.objects.filter(
        organization=actor.organization,
        bag__in=bags,
        **_span(_bounds(actor, request.date_from, request.date_to), "created_at"),
    )
    rows = publishable_counts(actor, rows)
    rows = effective_effects(rows, "bag__reading__event", include_voided=request.include_voided)
    if not request.include_voided:
        rows = rows.filter(void_fact__isnull=True)
    rows = _selected_rows(rows, identifiers)
    center = f"bag__{Bag.scope_center_lookup}"
    quadrant = f"bag__{Bag.scope_quadrant_lookup}"
    return [
        {
            "id": str(r["id"]),
            "counted_at": r["created_at"].isoformat(),
            "bag_code": r["bag__code"],
            "ordinal": r["ordinal"],
            "egg_count": r["value"],
            "viable_eggs": "" if r["viable_eggs"] is None else r["viable_eggs"],
            "total_examined": "" if r["total_examined"] is None else r["total_examined"],
            "voided": r["void_fact__pk"] is not None
            or r["bag__reading__event__voided_at"] is not None,
            "_user": r["created_by_id"],
            "_center": r[center],
            "_quadrant": r[quadrant],
        }
        for r in rows.order_by("created_at", "id").values(
            "id",
            "created_at",
            "bag__code",
            "ordinal",
            "value",
            "viable_eggs",
            "total_examined",
            "void_fact__pk",
            "bag__reading__event__voided_at",
            "created_by_id",
            center,
            quadrant,
        )[: request.max_rows + 1]
    ]


DATASETS: dict[str, Dataset] = {
    "releases": Dataset(("id", "device_time", "quantity", "quadrant_code"), _releases),
    "readings": Dataset(
        ("id", "recorded_at", "epi_week", "finding_code", "paddle_present", "has_eggs"), _readings
    ),
    "lab_results": Dataset(
        ("id", "counted_at", "bag_code", "ordinal", "egg_count", "viable_eggs", "total_examined"),
        _lab_results,
    ),
}


def _membership(actor: UploadActor) -> Any:  # noqa: ANN401
    from organizations.models import Membership

    return Membership.objects.get(user=actor.user, organization=actor.organization)


@dataclass(frozen=True)
class _IdColumn:
    """The organization's national ID column; Mexico keeps its `rfc` names (#462 alias)."""

    code: str | None
    header: str
    not_authorized: str

    @classmethod
    def for_country(cls, country: str) -> "_IdColumn":
        definition = type_for_country(country)
        if definition is None:
            return cls(None, NATIONAL_ID_COLUMN, NOTE_NATIONAL_ID_UNDEFINED)
        if definition.code == MX_RFC:
            return cls(MX_RFC, RFC_COLUMN, NOTE_RFC_NOT_AUTHORIZED)
        return cls(definition.code, NATIONAL_ID_COLUMN, NOTE_NATIONAL_ID_NOT_AUTHORIZED)


class _RfcResolver:
    """Prime outside locks; release cached values only after current grant/person revalidation.

    Resolves the organization's national ID type (RFC in Mexico). A country without a
    definition releases nothing: every row carries the `national_id_undefined` note.
    """

    def __init__(self, actor: UploadActor, recipient: str, purpose: str) -> None:
        self._actor = actor
        self._recipient = recipient.strip()
        self._purpose = purpose
        self.column = _IdColumn.for_country(actor.organization.country)
        self._grants: set[tuple[UUID, UUID | None]] = set()
        self._rfc: dict[UUID, tuple[UUID, str, str]] = {}
        self._identities: dict[UUID, tuple[UUID, str]] = {}

    def _load_grants(self) -> None:
        now = server_now()
        self._grants = (
            set(
                DataTransferAuthorization.objects.filter(
                    NATIONAL_ID_GRANT,
                    organization=self._actor.organization,
                    recipient_institution=self._recipient,
                    purpose=self._purpose,
                    valid_from__lte=now,
                    valid_until__gt=now,
                    revocation__isnull=True,
                ).values_list("center_id", "quadrant_id")
            )
            if self._recipient and self._purpose and self.column.code is not None
            else set()
        )

    def _authorized(self, center: Any, quadrant: Any) -> bool:  # noqa: ANN401
        return (center, quadrant) in self._grants

    def _people(self, users: Iterable[UUID]) -> list[tuple[Personnel, str, RfcEnvelope]]:
        """Files holding the organization's current type; another type is never released."""
        people = Personnel.objects.filter(
            organization=self._actor.organization, membership__user_id__in=users
        ).select_related("membership")
        found = []
        for person in people:
            stored = stored_national_id(person)
            if stored is not None and stored[0] == self.column.code:
                found.append((person, *stored))
        return found

    def prime(self, rows: list[dict[str, Any]]) -> None:
        """Batch personnel reads and keep external KMS I/O outside the final SQL boundary."""
        self._load_grants()
        users = {
            row["_user"]
            for row in rows
            if row["_user"] is not None and self._authorized(row["_center"], row["_quadrant"])
        }
        for person, code, envelope in self._people(users):
            self._rfc[person.membership.user_id] = (
                person.pk,
                envelope.fingerprint,
                decrypt_stored(self._actor.organization.pk, person.pk, code, envelope),
            )

    def recheck(self) -> None:
        """Called under the actor/Organization boundary; never performs external I/O."""
        self._load_grants()
        self._identities = {
            person.membership.user_id: (person.pk, envelope.fingerprint)
            for person, _code, envelope in self._people(self._rfc)
        }

    def resolve(self, user_id: UUID | None, center: Any, quadrant: Any) -> tuple[str, str]:  # noqa: ANN401
        if user_id is None:
            return "", self.column.not_authorized
        cached = self._rfc.get(user_id)
        if (
            cached is None
            or not self._authorized(center, quadrant)
            or self._identities.get(user_id) != cached[:2]
        ):
            return "", self.column.not_authorized
        return cached[2], ""


def _safe(value: object) -> object:
    """Neutralize spreadsheet formulas in text cells."""
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return "'" + value
    return value


def build_export(
    actor: UploadActor, request: ExportRequest
) -> tuple[tuple[str, ...], list[list[object]]]:
    spec = DATASETS[request.dataset]
    raw = spec.rows(actor, request, None)
    if len(raw) > request.max_rows:
        error = ExportTooLargeError if request.max_rows < EXPORT_MAX_ROWS else FieldValidationError
        raise error("date_to", "too_many_rows", {"max_rows": request.max_rows})
    resolver = _RfcResolver(actor, request.recipient_institution, request.purpose)
    resolver.prime(raw)
    identifiers = {row["id"] for row in raw}
    columns = (
        (*spec.columns, "voided")
        if request.include_voided and request.dataset != "releases"
        else spec.columns
    )
    with numeric_read_transaction(actor):
        raw = spec.rows(actor, request, identifiers)
        resolver.recheck()
        table = _export_table(columns, raw, resolver)
        if request.dataset == "lab_results":
            counts = list(
                EggCountAttempt.objects.filter(
                    organization=actor.organization, pk__in=[row["id"] for row in raw]
                )
            )
            publish_numeric_access_batch(actor, counts, NumericPublication(EXPORT_RUN, "result"))
        _record_export(actor, request, table)
    return (*columns, resolver.column.header, "note"), table


def _export_table(
    columns: tuple[str, ...], raw: list[dict[str, Any]], resolver: _RfcResolver
) -> list[list[object]]:
    table: list[list[object]] = []
    for row in raw:
        rfc, note = resolver.resolve(row["_user"], row["_center"], row["_quadrant"])
        table.append([_safe(row[c]) for c in columns] + [_safe(rfc), note])
    return table


def _record_export(actor: UploadActor, request: ExportRequest, table: list[list[object]]) -> None:
    ExportLog.objects.create(
        organization=actor.organization,
        created_by=actor.user,
        dataset=request.dataset,
        date_from=request.date_from,
        date_to=request.date_to,
        recipient_institution=request.recipient_institution.strip(),
        row_count=len(table),
        rfc_rows_released=sum(1 for row in table if row[-2] != ""),
    )


def to_csv(header: Iterable[str], table: list[list[object]]) -> bytes:
    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(header)
    writer.writerows(table)
    return buffer.getvalue().encode("utf-8-sig")


def _cell(ref: str, value: object) -> str:
    if isinstance(value, bool):
        return f'<c r="{ref}" t="b"><v>{int(value)}</v></c>'
    if isinstance(value, int | float):
        return f'<c r="{ref}"><v>{value}</v></c>'
    return f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(value))}</t></is></c>'


def _column(index: int) -> str:
    name = ""
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        name = chr(65 + rest) + name
    return name


def to_xlsx(header: Iterable[str], table: list[list[object]]) -> bytes:
    """Minimal SpreadsheetML workbook (stdlib only, no new dependency)."""
    rows_xml = []
    all_rows: list[list[object]] = [list(header), *table]
    for number, row in enumerate(all_rows, start=1):
        cells = "".join(_cell(f"{_column(i)}{number}", v) for i, v in enumerate(row))
        rows_xml.append(f'<row r="{number}">{cells}</row>')
    sheet = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"<sheetData>{''.join(rows_xml)}</sheetData></worksheet>"
    )
    parts = {
        "[Content_Types].xml": (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>"
        ),
        "xl/workbook.xml": (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<sheets><sheet name="export" sheetId="1" r:id="rId1"/></sheets></workbook>'
        ),
        "xl/_rels/workbook.xml.rels": (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            "</Relationships>"
        ),
        "xl/worksheets/sheet1.xml": sheet,
    }
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in parts.items():
            archive.writestr(name, content)
    return buffer.getvalue()


__all__ = ["DATASETS", "ExportTooLargeError", "build_export", "to_csv", "to_xlsx"]
