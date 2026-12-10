"""W71 report files (#459): the same payload as the screen, as CSV or a plain table PDF.

The file is built from the very payload the public route returns (same policy, mask, period
and scope), so a protected cell is a protected cell in the file. The head lines carry the
cut-off, the period and the policy string.
"""

import csv
import io
from dataclasses import dataclass
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from accounts.models import AccessLog, User
from organizations.models import Organization
from privacy import portal
from privacy.export_preview import pdf_text
from privacy.portal_config import PortalPolicy

# Written in the cells of a protected figure; never the value.
PROTECTED = "protected"
COLUMNS = {
    "releases_by_week": ["week_start", "area_code", "releases", "quantity", "suppressed"],
    "coverage": ["area_code", "releases", "suppressed"],
}
CONTENT_TYPES = {"csv": "text/csv; charset=utf-8", "pdf": "application/pdf"}
# Spreadsheet formula triggers (CSV injection); area codes are organization-defined text.
FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def report_payload(organization: Organization, policy: PortalPolicy, report: str) -> dict[str, Any]:
    if report == "coverage":
        return portal.coverage(organization, policy)
    return portal.releases_by_week(organization, policy)


def _cell(value: object) -> str:
    if value is None:
        return PROTECTED
    if isinstance(value, bool):
        return "true" if value else "false"
    text = str(value)
    return "'" + text if text.startswith(FORMULA_PREFIXES) else text


def report_table(report: str, payload: dict[str, Any]) -> tuple[list[str], list[list[str]]]:
    columns = COLUMNS[report]
    rows = payload["rows"] if report == "releases_by_week" else payload["areas"]
    return columns, [[_cell(row[column]) for column in columns] for row in rows]


def report_head(
    organization: Organization, report: str, payload: dict[str, Any]
) -> list[list[str]]:
    period = payload["period"]
    return [
        ["organization", organization.slug],
        ["report", report],
        ["cutoff", payload["cutoff"] or PROTECTED],
        ["period", period["kind"], period["from"] or "", period["to"] or ""],
        ["policy", payload["suppression_policy_version"]],
    ]


def to_csv(head: list[list[str]], columns: list[str], rows: list[list[str]]) -> bytes:
    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerows(head)
    writer.writerow([])
    writer.writerow(columns)
    writer.writerows(rows)
    return buffer.getvalue().encode("utf-8-sig")


def _escape(text: str) -> str:
    return pdf_text(text).replace("&", "&amp;").replace("<", "&lt;")


def to_pdf(head: list[list[str]], columns: list[str], rows: list[list[str]]) -> bytes:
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
    story: list[Any] = [Paragraph(_escape(" ".join(line)), style) for line in head]
    table = Table(
        [[Paragraph(_escape(cell), style) for cell in line] for line in [columns, *rows]],
        repeatRows=1,
    )
    table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    document.build([*story, Spacer(1, 8), table])
    return buffer.getvalue()


@dataclass(frozen=True)
class RenderedReport:
    organization: Organization
    report: str
    file_format: str
    payload: dict[str, Any]
    content: bytes


def render_report(
    organization: Organization, policy: PortalPolicy, file_name: str
) -> RenderedReport:
    """`file_name` is `<report>.<format>`; the payload is what the screen shows for this policy."""
    report, _dot, file_format = file_name.partition(".")
    payload = report_payload(organization, policy, report)
    head = report_head(organization, report, payload)
    columns, rows = report_table(report, payload)
    render = to_pdf if file_format == "pdf" else to_csv
    return RenderedReport(organization, report, file_format, payload, render(head, columns, rows))


def record_portal_download(user: User, policy: PortalPolicy, rendered: RenderedReport) -> None:
    """One receipt per signed-in W71 download: report, format and period, never row values."""
    period = rendered.payload["period"]
    AccessLog.objects.create(
        organization=rendered.organization,
        created_by=user,
        action=AccessLog.Action.PORTAL_DOWNLOADED,
        origin=AccessLog.Origin.WEB,
        revision=policy.revision,
        reason=(
            f"{rendered.report}:{rendered.file_format}:{period['kind']}"
            f":{period['from'] or ''}:{period['to'] or ''}"
        ),
    )
