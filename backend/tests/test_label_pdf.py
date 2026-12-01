"""The five W19 labels keep their identity readable and scannable whatever the branding is."""

from dataclasses import replace
from io import BytesIO
from uuid import UUID

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_c
import pytest
import zxingcpp
from PIL import Image

from reporting.exceptions import LabelIdentityTooLargeError, LabelIdentityUnsupportedGlyphError
from reporting.pdf import LabelContent, render_labels

QR_UUID = UUID("b66e5f8d-a416-48c4-a6dc-28bbcaaeb2ab")
KINDS = {
    "ovitrap": (90, 50),
    "bag": (100, 150),
    "lot": (100, 60),
    "release-device": (50, 30),
    "sample": (50, 25),
}
PHONE = "+52 999 123 4567 ext. 1234"


def label_content(kind, **changes):
    return replace(
        LabelContent(
            kind=kind,
            qr_uuid=QR_UUID,
            code="S-0121",
            organization_name="Organización Águila",
            phone="999 123 4567",
        ),
        **changes,
    )


def logo_png():
    logo = BytesIO()
    Image.new("RGB", (8, 8), (0, 68, 230)).save(logo, format="PNG")
    return logo.getvalue()


def page_texts(data):
    """The extracted text of every page, whitespace collapsed."""
    document = pdfium.PdfDocument(data)
    try:
        return [" ".join(page.get_textpage().get_text_bounded().split()) for page in document]
    finally:
        document.close()


def scanned(data, page_number=0):
    document = pdfium.PdfDocument(data)
    try:
        image = document[page_number].render(scale=300 / 72).to_pil()
    finally:
        document.close()
    return [scan.text for scan in zxingcpp.read_barcodes(image)]


def page_objects(page, kind):
    return list(page.get_objects(filter=[kind], max_depth=5))


@pytest.mark.parametrize(("kind", "size_mm"), list(KINDS.items()))
def test_actual_size_labels_have_readable_branding_and_round_trip_qr(kind, size_mm):
    content = label_content(kind)
    data = render_labels(content, 1, "label")
    document = pdfium.PdfDocument(data)
    page = document[0]
    assert page.get_size() == pytest.approx(tuple(value * 72 / 25.4 for value in size_mm), abs=0.01)
    sizes = []
    for text in page_objects(page, pdfium_c.FPDF_PAGEOBJ_TEXT):
        sizes.append(text.get_font_size())
    document.close()
    assert min(sizes) >= 7
    (text,) = page_texts(data)
    assert content.code in text
    assert "Organización Águila" in text
    assert content.phone in text
    assert scanned(data) == [f"wbf:1:{kind}:{content.qr_uuid}"]


def test_letter_grid_keeps_actual_size_and_exact_quantity_across_pages():
    data = render_labels(label_content("bag"), 5, "letter")
    document = pdfium.PdfDocument(data)
    assert [page.get_size() for page in document] == [(612, 792)] * 3
    document.close()
    assert sum(text.count("S-0121") for text in page_texts(data)) == 5


def test_two_hundred_copies_share_one_drawn_label_form():
    data = render_labels(label_content("sample"), 200, "letter")
    assert data.count(b"/Subtype /Form") == 1
    assert sum(text.count("S-0121") for text in page_texts(data)) == 200


def test_bag_prints_only_supplied_boolean_facts_and_sanitized_raster_branding():
    content = label_content(
        "bag",
        logo=logo_png(),
        fields=(("Papeleta presente", "Sí"), ("Tiene huevos", "No")),
    )
    data = render_labels(content, 2, "label")
    texts = page_texts(data)
    assert len(texts) == 2
    assert "Papeleta presente: Sí" in texts[0]
    assert "Tiene huevos: No" in texts[0]
    document = pdfium.PdfDocument(data)
    assert page_objects(document[0], pdfium_c.FPDF_PAGEOBJ_IMAGE)
    document.close()


@pytest.mark.parametrize("kind", KINDS)
def test_long_name_phone_and_logo_never_block_the_identity(kind):
    content = label_content(
        kind,
        organization_name="Organización de Vigilancia Entomológica " * 2,
        phone=PHONE,
        logo=logo_png(),
        fields=(("Semana", "2026-W49"),) if kind == "sample" else (),
    )
    assert len(content.organization_name) > 60
    data = render_labels(content, 1, "label")
    (text,) = page_texts(data)
    assert content.code in text
    assert PHONE in text  # a phone is never truncated: it outranks the name
    assert scanned(data) == [f"wbf:1:{kind}:{content.qr_uuid}"]
    document = pdfium.PdfDocument(data)
    page = document[0]
    width, height = page.get_size()
    for kind_of_object in (pdfium_c.FPDF_PAGEOBJ_TEXT, pdfium_c.FPDF_PAGEOBJ_IMAGE):
        for item in page_objects(page, kind_of_object):
            left, bottom, right, top = item.get_bounds()
            assert 0 <= left < right <= width
            assert 0 <= bottom < top <= height
    document.close()
    assert ("…" in text) == (kind in {"sample", "release-device"})


@pytest.mark.parametrize("kind", KINDS)
def test_unsupported_glyphs_are_replaced_instead_of_rejected(kind):
    content = label_content(kind, organization_name="Őrg ǅ 😀 Águila", phone="☎ 999")
    data = render_labels(content, 1, "label")
    (text,) = page_texts(data)
    assert "?rg ? ? Águila" in text
    assert not any(glyph in text for glyph in "Ő😀☎")
    assert content.code in text
    assert scanned(data) == [f"wbf:1:{kind}:{content.qr_uuid}"]


def test_unreadable_logo_is_omitted_and_the_label_still_prints():
    data = render_labels(label_content("lot", logo=b"not an image"), 1, "label")
    document = pdfium.PdfDocument(data)
    assert not page_objects(document[0], pdfium_c.FPDF_PAGEOBJ_IMAGE)
    document.close()
    assert scanned(data) == [f"wbf:1:lot:{QR_UUID}"]


def test_smallest_label_keeps_logo_and_wrapped_facts_inside_the_page():
    content = label_content(
        "sample", logo=logo_png(), fields=(("Semana", "2026-W49"), ("Origen", "OVT-0001"))
    )
    data = render_labels(content, 1, "label")
    (text,) = page_texts(data)
    assert "2026-W49" in text
    assert "OVT-0001" in text
    document = pdfium.PdfDocument(data)
    assert page_objects(document[0], pdfium_c.FPDF_PAGEOBJ_IMAGE)
    document.close()


def test_an_identity_that_cannot_fit_is_a_409_with_blocked_by():
    with pytest.raises(LabelIdentityTooLargeError) as failure:
        render_labels(label_content("sample", code="IDENTITY" * 20), 1, "label")
    assert failure.value.status_code == 409
    assert failure.value.blocked_by[0]["reason"] == "label_identity_too_large"


@pytest.mark.parametrize("kind", KINDS)
def test_an_identity_glyph_the_font_lacks_is_a_409_never_replaced(kind):
    with pytest.raises(LabelIdentityUnsupportedGlyphError) as failure:
        render_labels(label_content(kind, code="Lő-1"), 1, "label")
    assert failure.value.status_code == 409
    assert failure.value.code == "label_identity_unsupported_glyph"
    assert failure.value.blocked_by[0]["reason"] == "label_identity_unsupported_glyph"


@pytest.mark.parametrize("kind", KINDS)
def test_a_phone_that_cannot_fit_is_omitted_instead_of_truncated(kind):
    content = label_content(kind, phone="+52 999 123 4567 " * 300, organization_name="Águila")
    data = render_labels(content, 1, "label")
    (text,) = page_texts(data)
    assert "+52 999" not in text
    assert "Águila" in text
    assert scanned(data) == [f"wbf:1:{kind}:{content.qr_uuid}"]


def test_the_ovitrap_title_keeps_its_line_break():
    document = pdfium.PdfDocument(render_labels(label_content("ovitrap"), 1, "label"))
    raw = document[0].get_textpage().get_text_bounded()
    document.close()
    assert "Ovitrampa en uso" + chr(13) + chr(10) + "No retirar" in raw
