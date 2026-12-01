"""The five W19 labels retain actual dimensions, readable identities and scannable QR."""

from dataclasses import replace
from io import BytesIO
from uuid import UUID

import pytest

from core.exceptions import FieldValidationError
from reporting.pdf import LABEL_SIZES, LabelContent, render_labels


def label_content(kind):
    return LabelContent(
        kind=kind,
        qr_uuid=UUID("b66e5f8d-a416-48c4-a6dc-28bbcaaeb2ab"),
        code="S-0121",
        organization_name="Organización Águila",
        phone="999 123 4567",
    )


@pytest.mark.parametrize(
    ("kind", "size_mm"),
    [
        ("ovitrap", (90, 50)),
        ("bag", (100, 150)),
        ("lot", (100, 60)),
        ("release-device", (50, 30)),
        ("sample", (50, 25)),
    ],
)
def test_actual_size_labels_have_readable_branding_and_round_trip_qr(kind, size_mm):
    import pymupdf
    import zxingcpp
    from PIL import Image

    content = label_content(kind)
    with pymupdf.open(stream=render_labels(content, 1, "label"), filetype="pdf") as document:
        page = document[0]
        assert (page.rect.width, page.rect.height) == pytest.approx(
            tuple(value * 72 / 25.4 for value in size_mm), abs=0.01
        )
        assert LABEL_SIZES[kind] == size_mm
        text = page.get_text()
        assert content.code in text
        assert "Organización Águila" in " ".join(text.split())
        assert content.phone in " ".join(text.split())
        spans = [
            span
            for block in page.get_text("dict")["blocks"]
            if "lines" in block
            for line in block["lines"]
            for span in line["spans"]
        ]
        assert min(span["size"] for span in spans) >= 7
        image = Image.open(BytesIO(page.get_pixmap(dpi=300).tobytes("png")))
        scanned = zxingcpp.read_barcodes(image)
        assert [scan.text for scan in scanned] == [f"wbf:1:{kind}:{content.qr_uuid}"]


def test_letter_grid_keeps_actual_size_and_exact_quantity_across_pages():
    import pymupdf

    with pymupdf.open(
        stream=render_labels(label_content("bag"), 5, "letter"), filetype="pdf"
    ) as document:
        assert len(document) == 3
        assert [(page.rect.width, page.rect.height) for page in document] == [(612, 792)] * 3
        assert sum(page.get_text().count("S-0121") for page in document) == 5


def test_bag_prints_only_supplied_boolean_facts_and_sanitized_raster_branding():
    import pymupdf
    from PIL import Image

    logo = BytesIO()
    Image.new("RGB", (8, 8), (0, 68, 230)).save(logo, format="PNG")
    content = replace(
        label_content("bag"),
        logo=logo.getvalue(),
        fields=(("Papeleta presente", "Sí"), ("Tiene huevos", "No")),
    )
    with pymupdf.open(stream=render_labels(content, 2, "label"), filetype="pdf") as document:
        assert len(document) == 2
        text = document[0].get_text()
        assert "Papeleta presente: Sí" in text
        assert "Tiene huevos: No" in text
        assert "Conteo" not in text
        assert document[0].get_images()


def test_smallest_label_keeps_logo_and_wrapped_facts_inside_the_page():
    import pymupdf
    from PIL import Image

    logo = BytesIO()
    Image.new("RGB", (8, 8), (0, 68, 230)).save(logo, format="PNG")
    content = replace(
        label_content("sample"),
        logo=logo.getvalue(),
        fields=(("Semana", "2026-W49"), ("Origen", "OVT-0001")),
    )
    with pymupdf.open(stream=render_labels(content, 1, "label"), filetype="pdf") as document:
        page = document[0]
        text = page.get_text()
        assert "2026-W49" in text
        assert "OVT-0001" in text
        assert page.get_images()
        for block in page.get_text("dict")["blocks"]:
            assert page.rect.contains(pymupdf.Rect(block["bbox"]))


@pytest.mark.parametrize(
    "changes",
    [
        {"code": "IDENTITY" * 20},
        {"organization_name": "Organization " * 30},
        {"phone": "999 123 4567 " * 30},
        {"fields": (("Source", "A" * 400),)},
    ],
)
def test_oversized_content_is_a_coded_error_instead_of_clipped_identity(changes):
    with pytest.raises(FieldValidationError) as failure:
        render_labels(replace(label_content("sample"), **changes), 1, "label")
    assert failure.value.fields == {"label": [{"code": "label_content_too_large", "params": {}}]}
