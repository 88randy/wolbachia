"""W19 actual-size labels with canonical vector QR and embedded es-MX typography."""

from dataclasses import dataclass
from functools import cache
from io import BytesIO
from pathlib import Path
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

from core.exceptions import FieldValidationError
from ovitraps.qr import parse_qr

TEMPLATE_VERSION = "w19-v1"
LABEL_SIZES = {
    "ovitrap": (90, 50),
    "bag": (100, 150),
    "lot": (100, 60),
    "release-device": (50, 30),
    "sample": (50, 25),
}
TITLES = {
    "ovitrap": "Ovitrampa en uso\nNo retirar",
    "bag": "Bolsa de lectura",
    "lot": "Lote",
    "release-device": "Liberación",
    "sample": "Wolbachia",
}
FONT = "W19Vera"
BOLD_FONT = "W19VeraBold"
FONT_SIZE = 7
LINE_HEIGHT = 8.5
MARGIN = 2 * mm
GAP = 2 * mm
SHEET_MARGIN = 0.25 * 72
MAX_QUANTITY = 200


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
    title_lines: tuple[str, ...]
    body_lines: tuple[str, ...]


@cache
def _register_fonts() -> None:
    font_directory = Path(reportlab.__file__).parent / "fonts"
    pdfmetrics.registerFont(TTFont(FONT, str(font_directory / "Vera.ttf")))
    pdfmetrics.registerFont(TTFont(BOLD_FONT, str(font_directory / "VeraBd.ttf")))


def _wrap_text(text: str, width: float, font: str = FONT) -> tuple[str, ...]:
    """Preserve every identity character; wrapping never truncates or substitutes glyphs."""
    glyphs = pdfmetrics.getFont(font).face.charToGlyph
    if any(character != "\n" and ord(character) not in glyphs for character in text):
        raise FieldValidationError("label", "label_unsupported_character")
    lines: list[str] = []
    current = ""
    for character in text:
        if character == "\n":
            lines.append(current)
            current = ""
            continue
        if current and pdfmetrics.stringWidth(current + character, font, FONT_SIZE) > width:
            word_break = current.rfind(" ")
            if word_break > 0:
                lines.append(current[: word_break + 1])
                current = current[word_break + 1 :]
            else:
                lines.append(current)
                current = ""
        current += character
    if current:
        lines.append(current)
    return tuple(lines)


def _layout(content: LabelContent) -> LabelLayout:
    width, height = (value * mm for value in LABEL_SIZES[content.kind])
    qr_size = min(32 * mm, height - 2 * MARGIN - LINE_HEIGHT)
    code_lines = _wrap_text(content.code, qr_size, BOLD_FONT)
    body_width = width - qr_size - 2 * MARGIN - GAP
    title_width = body_width - (6 * mm if content.logo else 0)
    title_lines = _wrap_text(TITLES[content.kind], title_width, BOLD_FONT)
    text = [content.organization_name]
    if content.kind == "ovitrap":
        text.append("Vigilancia del mosquito del dengue. Si tienes dudas, llama:")
    text.append(content.phone)
    text.extend(f"{name}: {value}" for name, value in content.fields)
    body_lines = tuple(line for value in text if value for line in _wrap_text(value, body_width))
    header_height = max(len(title_lines) * LINE_HEIGHT, 5 * mm if content.logo else 0)
    if (
        len(code_lines) * LINE_HEIGHT + qr_size > height - 2 * MARGIN
        or header_height + len(body_lines) * LINE_HEIGHT > height - 2 * MARGIN
    ):
        raise FieldValidationError("label", "label_content_too_large")
    return LabelLayout(width, height, qr_size, code_lines, title_lines, body_lines)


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
    if content.logo:
        canvas.drawImage(
            ImageReader(BytesIO(content.logo)),
            layout.width - MARGIN - 5 * mm,
            layout.height - MARGIN - 5 * mm,
            width=5 * mm,
            height=5 * mm,
            preserveAspectRatio=True,
            mask="auto",
        )
        baseline = min(baseline, layout.height - MARGIN - 5 * mm - FONT_SIZE)
    canvas.setFont(FONT, FONT_SIZE)
    for line in layout.body_lines:
        canvas.drawString(text_left, baseline, line)
        baseline -= LINE_HEIGHT


def render_labels(content: LabelContent, quantity: int, paper: str) -> bytes:
    """Render bounded label pages or an unscaled US-letter grid without external I/O."""
    if content.kind not in LABEL_SIZES:
        raise FieldValidationError("kind", "invalid_choice")
    if paper not in ("label", "letter"):
        raise FieldValidationError("paper", "invalid_choice")
    if not 1 <= quantity <= MAX_QUANTITY:
        raise FieldValidationError("quantity", "out_of_range")
    _register_fonts()
    layout = _layout(content)
    page_size = (layout.width, layout.height) if paper == "label" else letter
    columns = 1 if paper == "label" else int((letter[0] - 2 * SHEET_MARGIN) // layout.width)
    rows = 1 if paper == "label" else int((letter[1] - 2 * SHEET_MARGIN) // layout.height)
    per_page = columns * rows
    output = BytesIO()
    canvas = Canvas(output, pagesize=page_size, invariant=True, pageCompression=1)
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
        _draw_label(canvas, content, layout)
        canvas.restoreState()
    canvas.save()
    return output.getvalue()
