"""Synthetic W57 sources, file decoding and protected RFC shared by privacy tests."""

import csv
import io
import zipfile
from datetime import timedelta
from uuid import uuid4
from xml.etree import ElementTree

from rest_framework.test import APIClient

from accounts import rfc_crypto
from accounts.models import Personnel
from accounts.rfc_crypto import encrypt_rfc
from lab.access import LabTarget
from lab.commands import execute_lab_command
from lab.models import EggCountAttempt
from ovitraps.models import OvitrapReading
from privacy.models import DataTransferAuthorization
from privacy.permissions import EXPORT_RUN
from tests.factories import FieldEventFactory
from tests.lab_support import AT, capture_bag, command, count_input, lab_context, receive
from tests.ovitrap_support import envelope, ingest
from tests.test_rfc_crypto import SYNTHETIC_RFC, FakeKms


def export_context(monkeypatch):
    context = lab_context(monkeypatch)
    context.field.profile.permission_codes.append(EXPORT_RUN)
    context.field.profile.save(update_fields=["permission_codes"])
    monkeypatch.setattr("privacy.exports.server_now", lambda: AT)
    return context


def export_client(actor):
    client = APIClient()
    client.force_authenticate(actor.user)
    return client


def export_query(dataset, file_format="csv", **changes):
    return {
        "dataset": dataset,
        "file_format": file_format,
        "date_from": AT.date().isoformat(),
        "date_to": AT.date().isoformat(),
        **changes,
    }


def decoded_export(response):
    assert response.status_code == 200, response.content
    if response["Content-Type"].startswith("text/csv"):
        reader = csv.DictReader(io.StringIO(response.content.decode("utf-8-sig")))
        return reader.fieldnames, list(reader)
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        root = ElementTree.fromstring(archive.read("xl/worksheets/sheet1.xml"))  # noqa: S314 -- our renderer's synthetic bytes only
    namespace = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    values = [
        ["".join(cell.itertext()) for cell in row]
        for row in root.findall("s:sheetData/s:row", namespace)
    ]
    header, *rows = values
    return header, [dict(zip(header, row, strict=True)) for row in rows]


def counted_bag(context, code, value=1, **values):
    bag = capture_bag(context, code, new_source=True, **values)
    receipt = receive(context, bag)
    assert receipt.status == 200, receipt.body
    outcome = execute_lab_command(context.actor, count_input(context, bag, value))
    assert outcome.status == 201, outcome.body
    return bag, EggCountAttempt.objects.get(pk=outcome.body["count"]["id"])


def void_reading(context, bag):
    capture = envelope(
        context.field,
        "record.void",
        voids_event_id=bag.event_id,
        payload={"reason_code": "other", "reason": "Synthetic export source correction"},
    )
    assert ingest(context.field, capture).status == "accepted"


def void_count(context, count):
    result = command(
        context,
        "void_count",
        LabTarget("count", count.pk),
        {"expected_revision": 1, "reason_code": "other", "reason": "Synthetic export correction"},
    )
    assert result.status == 200, result.body


def legacy_unapplied_reading(context, reading):
    source = FieldEventFactory(
        organization=context.actor.organization,
        created_by=context.actor.user,
        status="in_review",
        status_code="clock_skew",
    )
    fields = {
        field.attname: getattr(reading, field.attname)
        for field in OvitrapReading._meta.concrete_fields
        if field.name not in {"id", "created_at", "event"}
    }
    return OvitrapReading.objects.create(id=uuid4(), event=source, **fields)


def protected_rfc(context, monkeypatch, settings):
    kms = FakeKms()
    monkeypatch.setattr(rfc_crypto, "_kms_client", lambda: kms)
    settings.RFC_KMS_KEY_ID = "wrap-v1"
    settings.RFC_KMS_HMAC_KEY_ID = "synthetic-mac-key"
    person = Personnel(
        organization=context.actor.organization,
        created_by=context.actor.user,
        membership=context.member,
        center=context.field.point.block.quadrant.center,
        display_name="Synthetic export operator",
    )
    wrapped = encrypt_rfc(context.actor.organization.pk, person.pk, SYNTHETIC_RFC)
    for field, value in vars(wrapped).items():
        setattr(person, f"rfc_{field}", value)
    person.save()
    return person, kms


def transfer_grant(context, **changes):
    return DataTransferAuthorization.objects.create(
        **{
            "organization": context.actor.organization,
            "created_by": context.actor.user,
            "recipient_institution": "Synthetic recipient",
            "purpose": "uieb_shipment",
            "fields": ["rfc"],
            "center": context.field.point.block.quadrant.center,
            "quadrant": context.field.point.block.quadrant,
            "valid_from": AT - timedelta(days=1),
            "valid_until": AT + timedelta(days=1),
            "reference": "Synthetic export authorization only",
            **changes,
        }
    )
