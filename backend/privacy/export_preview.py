"""First rows of a stored export artifact, as JSON or as a plain table PDF (#457).

Generic table only: no legal edition (E-Ov2, Annex VI) is rendered here. The caller has already
passed `open_export_artifact`, so authority, expiry, RFC grant and the byte hash are checked.
"""

import csv
import io
import zipfile
from typing import BinaryIO
from xml.etree import ElementTree  # noqa: S405 -- the bytes are our own artifact, hash-verified.

from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle

PREVIEW_ROWS = 50
MAX_CELL = 60
SHEET = "xl/worksheets/sheet1.xml"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def _xlsx_rows(stream: BinaryIO, limit: int) -> list[list[str]]:
    with zipfile.ZipFile(stream) as archive:
        root = ElementTree.fromstring(archive.read(SHEET))  # noqa: S314
    rows: list[list[str]] = []
    for row in root.iter(f"{NS}row"):
        if len(rows) > limit:
            break
        cells = []
        for cell in row.iter(f"{NS}c"):
            text = cell.find(f"{NS}is/{NS}t")
            value = cell.find(f"{NS}v")
            cells.append(
                text.text or ""
                if text is not None
                else (value.text or "" if value is not None else "")
            )
        rows.append(cells)
    return rows


def preview_table(stream: BinaryIO, file_format: str) -> tuple[list[str], list[list[str]], bool]:
    """`(header, first PREVIEW_ROWS rows, truncated)` as text."""
    if file_format == "xlsx":
        rows = _xlsx_rows(stream, PREVIEW_ROWS)
        more = len(rows) > PREVIEW_ROWS + 1
    else:
        reader = csv.reader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))
        rows = []
        more = False
        for row in reader:
            if len(rows) > PREVIEW_ROWS:
                more = True
                break
            rows.append(row)
    header, body = (rows[0], rows[1 : PREVIEW_ROWS + 1]) if rows else ([], [])
    return header, body, more


def pdf_text(value: str) -> str:
    """Built-in PDF fonts cover Latin-1 only; anything else becomes `?` (cut, never overflow)."""
    text = value.encode("latin-1", "replace").decode("latin-1")
    return text if len(text) <= MAX_CELL else text[: MAX_CELL - 1] + "..."


def preview_pdf(header: list[str], rows: list[list[str]]) -> bytes:
    buffer = io.BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=landscape(letter),
        leftMargin=24,
        rightMargin=24,
        topMargin=24,
        bottomMargin=24,
    )
    style = getSampleStyleSheet()["BodyText"]
    style.fontSize = 6
    style.leading = 7
    data = [
        [
            Paragraph(pdf_text(cell).replace("&", "&amp;").replace("<", "&lt;"), style)
            for cell in row
        ]
        for row in [header, *rows]
    ]
    table = Table(data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    document.build([table])
    return buffer.getvalue()
