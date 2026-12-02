"""An RFC requires the export's exact live recipient, purpose and scope authorization."""

import pytest

from privacy.exports import ExportRequest, build_export
from privacy.models import DataTransferRevocation, ExportLog
from privacy.serializers import ExportQuerySerializer
from tests.export_support import (
    decoded_export,
    export_client,
    export_context,
    export_query,
    protected_rfc,
    transfer_grant,
)
from tests.lab_support import AT, capture_bag
from tests.test_rfc_crypto import SYNTHETIC_RFC


def test_export_purpose_is_optional_but_limited_to_authorization_choices():
    omitted = ExportQuerySerializer(data=export_query("readings"))
    matching = ExportQuerySerializer(data=export_query("readings", purpose="uieb_shipment"))
    unsupported = ExportQuerySerializer(data=export_query("readings", purpose="unregistered"))

    assert omitted.is_valid(), omitted.errors
    assert omitted.validated_data["purpose"] == ""
    assert matching.is_valid(), matching.errors
    assert matching.validated_data["purpose"] == "uieb_shipment"
    assert not unsupported.is_valid()


@pytest.mark.django_db
@pytest.mark.parametrize(
    "case", ["missing", "wrong", "matching", "expired", "revoked", "missing_person"]
)
def test_only_an_exact_live_export_purpose_releases_the_protected_rfc(monkeypatch, settings, case):
    context = export_context(monkeypatch)
    capture_bag(context, "EXPORT-PURPOSE")
    if case != "missing_person":
        protected_rfc(context, monkeypatch, settings)
    grant = transfer_grant(context, **({"valid_until": AT} if case == "expired" else {}))
    if case == "revoked":
        DataTransferRevocation.objects.create(
            organization=context.actor.organization,
            created_by=context.actor.user,
            authorization=grant,
            reason="Synthetic purpose authorization withdrawal",
        )
    purpose = {"missing": "", "wrong": "different_internal_purpose"}.get(case, "uieb_shipment")

    header, rows = build_export(
        context.actor,
        ExportRequest("readings", AT.date(), AT.date(), "Synthetic recipient", purpose=purpose),
    )

    assert len(rows) == 1
    rfc, note = rows[0][header.index("operator_rfc")], rows[0][header.index("note")]
    assert (rfc, note) == (
        (SYNTHETIC_RFC, "") if case == "matching" else ("", "rfc_not_authorized")
    )
    assert ExportLog.objects.get().rfc_rows_released == int(case == "matching")


@pytest.mark.django_db
def test_export_http_propagates_purpose_and_omission_fails_closed(monkeypatch, settings):
    context = export_context(monkeypatch)
    capture_bag(context, "EXPORT-PURPOSE-WIRE")
    protected_rfc(context, monkeypatch, settings)
    transfer_grant(context)
    client = export_client(context.actor)

    for purpose, expected in ((None, ""), ("uieb_shipment", SYNTHETIC_RFC)):
        query = export_query("readings", recipient_institution="Synthetic recipient")
        if purpose is not None:
            query["purpose"] = purpose
        _header, rows = decoded_export(client.get("/api/v1/export/", query))
        assert rows[0]["operator_rfc"] == expected
        assert rows[0]["note"] == ("" if expected else "rfc_not_authorized")
    assert (
        client.get("/api/v1/export/", export_query("readings", purpose="unregistered")).status_code
        == 400
    )


@pytest.mark.django_db
def test_center_only_authorization_does_not_cover_a_quadrant_export(monkeypatch, settings):
    context = export_context(monkeypatch)
    capture_bag(context, "EXPORT-EXACT-PAIR")
    protected_rfc(context, monkeypatch, settings)
    transfer_grant(context, quadrant=None)

    header, rows = build_export(
        context.actor,
        ExportRequest(
            "readings", AT.date(), AT.date(), "Synthetic recipient", purpose="uieb_shipment"
        ),
    )

    assert rows[0][header.index("operator_rfc")] == ""
    assert rows[0][header.index("note")] == "rfc_not_authorized"
    assert ExportLog.objects.get().rfc_rows_released == 0
