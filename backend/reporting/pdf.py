"""W19 actual-size labels with canonical vector QR and embedded es-MX typography.

Only the identity (QR and human code) is mandatory; every other text is fitted, cut with an
ellipsis or omitted, and glyphs the font lacks are replaced.
"""

from dataclasses import dataclass
from functools import cache
from io import BytesIO
from pathlib import Path
from typing import cast
from uuid import UUID

import reportlab
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

from ovitraps.qr import parse_qr
from reporting.copy import ELLIPSIS, OVITRAP_NOTICE, TITLES
from reporting.exceptions import LabelIdentityTooLargeError, LabelIdentityUnsupportedGlyphError

TEMPLATE_VERSION = "w19-v1"
LABEL_SIZES = {
    "ovitrap": (90, 50),
    "bag": (100, 150),
    "lot": (100, 60),
    "release-device": (50, 30),
    "sample": (50, 25),
}
FORM_NAME = "w19-label"
FONT = "W19Vera"
BOLD_FONT = "W19VeraBold"
FONT_SIZE = 7
LINE_HEIGHT = 8.5
MARGIN = 2 * mm
GAP = 2 * mm
SHEET_MARGIN = 0.25 * 72
LOGO_SIZE = 5 * mm
LOGO_SPACE = LOGO_SIZE + 1 * mm
MAX_QR_SIZE = 32 * mm
MIN_QR_SIZE = 15 * mm  # below this a 63-character payload is no longer a reliable scan
MIN_BODY_WIDTH = 10 * mm
REPLACEMENT = "?"


@dataclass(frozen=True)
class LabelContent:
    kind: str
    qr_uuid: UUID
    code: str
    organization_name: str
    phone: str
    logo: bytes = b""
    fields: tuple[tuple[str, str], ...] = ()


@dataclass(frozen=True)
class LabelLayout:
    width: float
    height: float
    qr_size: float
    code_lines: tuple[str, ...]
    logo: ImageReader | None
    title_lines: tuple[str, ...]
    body_lines: tuple[str, ...]


@cache
def _register_fonts() -> None:
    font_directory = Path(reportlab.__file__).parent / "fonts"
    pdfmetrics.registerFont(TTFont(FONT, str(font_directory / "Vera.ttf")))
    pdfmetrics.registerFont(TTFont(BOLD_FONT, str(font_directory / "VeraBd.ttf")))


def _glyphs(font: str) -> dict[int, int]:
    glyphs: dict[int, int] = cast(TTFont, pdfmetrics.getFont(font)).face.charToGlyph
    return glyphs


def _replace_glyphs(text: str, font: str) -> str:
    """Replace glyphs the font lacks, keeping line breaks: branding never rejects a label."""
    glyphs = _glyphs(font)
    return "".join(c if c == "\n" or ord(c) in glyphs else REPLACEMENT for c in text)


def _clean(text: str, font: str) -> str:
    """Free text (organization name, phone, facts): one line of renderable glyphs."""
    return _replace_glyphs(" ".join(text.split()), font)


def _wrap_text(text: str, width: float, font: str = FONT) -> tuple[str, ...]:
    """Break at spaces, or inside a word that is wider than the column."""
    lines: list[str] = []
    for paragraph in text.split("\n"):
        current = ""
        for character in paragraph:
            if current and pdfmetrics.stringWidth(current + character, font, FONT_SIZE) > width:
                word_break = current.rfind(" ")
                if word_break > 0:
                    lines.append(current[: word_break + 1])
                    current = current[word_break + 1 :]
                else:
                    lines.append(current)
                    current = ""
            current += character
        lines.append(current)
    return tuple(line for line in lines if line)


def _ellipsize(line: str, width: float, font: str = FONT) -> str:
    line = line.rstrip()
    while line and pdfmetrics.stringWidth(line + ELLIPSIS, font, FONT_SIZE) > width:
        line = line[:-1]
    return line + ELLIPSIS


def _fit(lines: tuple[str, ...], budget: int, column: tuple[float, str]) -> tuple[str, ...]:
    """The lines that fit `budget`, the last one cut with an ellipsis; none when no room."""
    if budget <= 0 or len(lines) <= budget:
        return lines[: max(budget, 0)]
    return (*lines[: budget - 1], _ellipsize(lines[budget - 1], *column))


def _load_logo(data: bytes) -> ImageReader | None:
    if not data:
        return None
    try:
        reader = ImageReader(BytesIO(data))
        reader.getSize()
    except (OSError, ValueError, SyntaxError):
        return None
    return reader


def _identity(content: LabelContent, inner_height: float) -> tuple[float, tuple[str, ...]]:
    """The mandatory part: the largest QR that leaves room for its wrapped human code."""
    glyphs = _glyphs(BOLD_FONT)
    if any(ord(character) not in glyphs for character in content.code):
        raise LabelIdentityUnsupportedGlyphError  # identity text is never altered
    qr_size = min(MAX_QR_SIZE, inner_height - LINE_HEIGHT)
    while qr_size >= MIN_QR_SIZE:
        code_lines = _wrap_text(content.code, qr_size, BOLD_FONT)
        needed = inner_height - len(code_lines) * LINE_HEIGHT
        if needed >= qr_size:
            return qr_size, code_lines
        qr_size = needed
    raise LabelIdentityTooLargeError


def _layout(content: LabelContent) -> LabelLayout:
    width, height = (value * mm for value in LABEL_SIZES[content.kind])
    inner_height = height - 2 * MARGIN
    qr_size, code_lines = _identity(content, inner_height)
    body_width = width - qr_size - 2 * MARGIN - GAP
    if body_width < MIN_BODY_WIDTH:
        return LabelLayout(width, height, qr_size, code_lines, None, (), ())
    logo = _load_logo(content.logo) if body_width - LOGO_SPACE >= MIN_BODY_WIDTH else None
    title_width = body_width - (LOGO_SPACE if logo else 0)
    budget = int(inner_height // LINE_HEIGHT)
    title_text = _replace_glyphs(TITLES[content.kind], BOLD_FONT)
    title_lines = _fit(
        _wrap_text(title_text, title_width, BOLD_FONT), budget, (title_width, BOLD_FONT)
    )
    budget = int(
        (inner_height - max(len(title_lines) * LINE_HEIGHT, LOGO_SIZE if logo else 0))
        // LINE_HEIGHT
    )
    # Listed in display order; facts claim the room first, then phone, name, notice. A phone is
    # all or nothing: a truncated number is useless.
    items = [(2, content.organization_name, False)]
    if content.kind == "ovitrap":
        items.append((3, OVITRAP_NOTICE, False))
    items.append((1, content.phone, True))
    items.extend((0, f"{name}: {value}", False) for name, value in content.fields)
    chosen: dict[int, tuple[str, ...]] = {}
    for index in sorted(range(len(items)), key=lambda position: items[position][0]):
        _, text, whole = items[index]
        lines = _wrap_text(_clean(text, FONT), body_width)
        chosen[index] = (
            () if whole and len(lines) > budget else _fit(lines, budget, (body_width, FONT))
        )
        budget -= len(chosen[index])
    body_lines = tuple(line for index in range(len(items)) for line in chosen[index])
    return LabelLayout(width, height, qr_size, code_lines, logo, title_lines, body_lines)


def _draw_qr(canvas: Canvas, content: LabelContent, layout: LabelLayout) -> None:
    payload = f"wbf:1:{content.kind}:{content.qr_uuid}"
    parse_qr(payload)
    qr = QrCodeWidget(payload, barWidth=layout.qr_size, barHeight=layout.qr_size, barBorder=4)
    drawing = Drawing(layout.qr_size, layout.qr_size)
    drawing.add(qr)
    renderPDF.draw(drawing, canvas, MARGIN, layout.height - MARGIN - layout.qr_size)
    canvas.setFont(BOLD_FONT, FONT_SIZE)
    baseline = layout.height - MARGIN - layout.qr_size - FONT_SIZE
    for line in layout.code_lines:
        canvas.drawCentredString(MARGIN + layout.qr_size / 2, baseline, line)
        baseline -= LINE_HEIGHT


def _draw_label(canvas: Canvas, content: LabelContent, layout: LabelLayout) -> None:
    canvas.setLineWidth(0.5)
    canvas.rect(0.5, 0.5, layout.width - 1, layout.height - 1)
    _draw_qr(canvas, content, layout)
    text_left = MARGIN + layout.qr_size + GAP
    baseline = layout.height - MARGIN - FONT_SIZE
    canvas.setFont(BOLD_FONT, FONT_SIZE)
    for line in layout.title_lines:
        canvas.drawString(text_left, baseline, line)
        baseline -= LINE_HEIGHT
    if layout.logo:
        canvas.drawImage(
            layout.logo,
            layout.width - MARGIN - LOGO_SIZE,
            layout.height - MARGIN - LOGO_SIZE,
            width=LOGO_SIZE,
            height=LOGO_SIZE,
            preserveAspectRatio=True,
            mask="auto",
        )
        baseline = min(baseline, layout.height - MARGIN - LOGO_SIZE - FONT_SIZE)
    canvas.setFont(FONT, FONT_SIZE)
    for line in layout.body_lines:
        canvas.drawString(text_left, baseline, line)
        baseline -= LINE_HEIGHT


def render_labels(content: LabelContent, quantity: int, paper: str) -> bytes:
    """Render label pages or an unscaled US-letter grid without external I/O.

    `quantity` and `paper` are validated at the edge (serializer) and by the receipt CHECKs.
    """
    _register_fonts()
    layout = _layout(content)
    page_size = (layout.width, layout.height) if paper == "label" else letter
    columns = 1 if paper == "label" else int((letter[0] - 2 * SHEET_MARGIN) // layout.width)
    rows = 1 if paper == "label" else int((letter[1] - 2 * SHEET_MARGIN) // layout.height)
    per_page = columns * rows
    output = BytesIO()
    canvas = Canvas(output, pagesize=page_size, invariant=True, pageCompression=1)
    # One form XObject: the QR is encoded and drawn once, every copy only references it.
    canvas.beginForm(FORM_NAME, 0, 0, layout.width, layout.height)
    _draw_label(canvas, content, layout)
    canvas.endForm()
    for index in range(quantity):
        position = index % per_page
        if index and position == 0:
            canvas.showPage()
        canvas.saveState()
        if paper == "letter":
            canvas.translate(
                SHEET_MARGIN + position % columns * layout.width,
                letter[1] - SHEET_MARGIN - (position // columns + 1) * layout.height,
            )
        canvas.doForm(FORM_NAME)
        canvas.restoreState()
    canvas.save()
    return output.getvalue()
