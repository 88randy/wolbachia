"""#462 S3: national ID per country with a synthetic second type and a fake KMS.

`ZZ-SYNTH` (user-assigned country code ZZ) exists only here; Mexico keeps RFC unchanged.
"""

import importlib
from types import SimpleNamespace

import pytest
from django.db import DatabaseError, connection, transaction
from rest_framework.test import APIClient

from accounts import national_ids
from accounts.models import AccessLog, NationalIdType, Personnel
from accounts.rfc_crypto import encrypt_rfc
from organizations.models import Center, Organization
from privacy.exports import ExportRequest, build_export
from privacy.models import ExportLog
from tests.export_support import export_context, protected_rfc, transfer_grant
from tests.factories import OrganizationFactory
from tests.lab_support import AT, capture_bag
from tests.test_accounts_b_02 import make_actor, make_person
from tests.test_accounts_b_02 import setup as setup  # noqa: F401 -- shared fixture
from tests.test_rfc_crypto import SYNTHETIC_RFC

pytestmark = pytest.mark.django_db

SYNTHETIC_ID = "1234-5678"
NORMALIZED_ID = "12345678"


def synthetic_type() -> NationalIdType:
    return NationalIdType.objects.create(
        code="ZZ-SYNTH",
        country="ZZ",
        pattern="[0-9]{8}",
        normalization=NationalIdType.Normalization.NFKC_UPPER_STRIP,
        label_key="users.nationalId.generic",
    )


def move_to(organization: Organization, country: str) -> None:
    Organization.objects.filter(pk=organization.pk).update(country=country)
    organization.country = country


def client_for(actor) -> APIClient:
    client = APIClient()
    client.force_authenticate(actor.user)
    return client


@pytest.fixture
def zz(setup):  # noqa: F811 -- pytest fixture injection
    synthetic_type()
    move_to(setup.actor.organization, "ZZ")
    return setup


def test_synthetic_type_validates_encrypts_and_reveals_with_a_receipt(zz):
    client = client_for(zz.actor)
    base = {"username": "synthetic-zz", "display_name": "Synthetic", "center_id": zz.center.pk}

    invalid = client.post("/api/v1/users/", {**base, "national_id": "abc"}, format="json")
    alias = client.post("/api/v1/users/", {**base, "rfc": SYNTHETIC_RFC}, format="json")
    created = client.post("/api/v1/users/", {**base, "national_id": SYNTHETIC_ID}, format="json")

    assert invalid.status_code == 400
    assert invalid.data["fields"] == {
        "national_id": [{"code": "national_id_invalid", "params": {"type": "ZZ-SYNTH"}}]
    }
    assert alias.data["fields"] == {"rfc": [{"code": "unsupported", "params": {}}]}
    assert created.status_code == 201, created.data
    assert created.data["national_id_type"] == "ZZ-SYNTH"
    assert created.data["has_rfc"] is False
    person = Personnel.objects.get(pk=created.data["personnel_id"])
    assert NORMALIZED_ID.encode() not in bytes(person.national_id_ciphertext)
    assert not person.rfc_ciphertext  # only MX-RFC is mirrored to the legacy fields

    user_id = created.data["id"]
    assert client.post(f"/api/v1/users/{user_id}/reveal-rfc/").status_code == 404
    revealed = client.post(f"/api/v1/users/{user_id}/reveal-national-id/")
    assert revealed.status_code == 200
    assert revealed.data == {"national_id": NORMALIZED_ID, "type": "ZZ-SYNTH"}
    assert "no-store" in revealed["Cache-Control"]
    receipt = AccessLog.objects.get(target=person, action=AccessLog.Action.REVEAL_RFC)
    assert NORMALIZED_ID not in str(receipt.__dict__)


def test_reveal_requires_the_reveal_permission(zz):
    _person, member = make_person(zz.actor, zz.center, national_id=SYNTHETIC_ID)
    reader, _, _ = make_actor(zz.actor.organization, ["user.read"])

    response = client_for(reader).post(f"/api/v1/users/{member.user_id}/reveal-national-id/")

    assert response.status_code in {403, 404}
    assert not AccessLog.objects.filter(action=AccessLog.Action.REVEAL_RFC).exists()


def test_duplicates_are_refused_per_organization_and_type(zz):
    person, _ = make_person(zz.actor, zz.center, national_id=SYNTHETIC_ID)
    client = client_for(zz.actor)

    duplicate = client.post(
        "/api/v1/users/",
        {
            "username": "synthetic-duplicate",
            "display_name": "Synthetic",
            "center_id": zz.center.pk,
            "national_id": NORMALIZED_ID,
        },
        format="json",
    )
    other_org = OrganizationFactory(country="ZZ")
    other_actor, _, _ = make_actor(other_org)
    other_center = Center.objects.create(
        organization=other_org, created_by=other_actor.user, code="OTHER", name="Other"
    )
    foreign, _ = make_person(other_actor, other_center, national_id=SYNTHETIC_ID)

    assert duplicate.status_code == 400
    assert duplicate.data["fields"] == {
        "national_id": [{"code": "national_id_duplicate", "params": {}}]
    }
    assert foreign.national_id_fingerprint != person.national_id_fingerprint


def test_mexico_national_id_input_is_the_rfc_and_mirrors_the_legacy_fields(setup):  # noqa: F811
    person, member = make_person(setup.actor, setup.center, national_id=" test-000101-aa0 ")
    client = client_for(setup.actor)

    assert person.national_id_type_id == "MX-RFC"
    assert bytes(person.rfc_ciphertext) == bytes(person.national_id_ciphertext)
    assert person.rfc_fingerprint == person.national_id_fingerprint
    generic = client.post(f"/api/v1/users/{member.user_id}/reveal-national-id/")
    alias = client.post(f"/api/v1/users/{member.user_id}/reveal-rfc/")
    assert generic.data == {"national_id": SYNTHETIC_RFC, "type": "MX-RFC"}
    assert alias.data == {"rfc": SYNTHETIC_RFC}
    assert client.get("/api/v1/me/").data["organization"]["national_id_type"]["code"] == "MX-RFC"


def test_country_without_definition_hides_and_refuses_the_field(setup):  # noqa: F811
    move_to(setup.actor.organization, "GT")
    client = client_for(setup.actor)

    refused = client.post(
        "/api/v1/users/",
        {
            "username": "synthetic-gt",
            "display_name": "Synthetic",
            "center_id": setup.center.pk,
            "national_id": SYNTHETIC_ID,
        },
        format="json",
    )

    assert client.get("/api/v1/me/").data["organization"]["national_id_type"] is None
    assert refused.data["fields"] == {
        "national_id": [{"code": "national_id_unsupported", "params": {}}]
    }


def test_country_change_is_refused_while_personnel_hold_the_old_type(setup):  # noqa: F811
    organization = setup.actor.organization
    move_to(organization, "GT")  # no IDs yet: allowed
    move_to(organization, "MX")
    make_person(setup.actor, setup.center, rfc=SYNTHETIC_RFC)

    with pytest.raises(DatabaseError, match="country locked"), transaction.atomic():
        Organization.objects.filter(pk=organization.pk).update(country="GT")


def test_type_must_match_the_organization_country(zz):
    person, _ = make_person(zz.actor, zz.center)
    envelope = national_ids.encrypt(
        national_ids.type_for_country("MX"), zz.actor.organization.pk, person.pk, SYNTHETIC_RFC
    )
    for part, value in vars(envelope).items():
        setattr(person, f"national_id_{part}", value)
        setattr(person, f"rfc_{part}", value)
    person.national_id_type_id = "MX-RFC"
    person.revision += 1

    with pytest.raises(DatabaseError, match="country mismatch"), transaction.atomic():
        person.save()


def legacy_rfc_person(setup) -> Personnel:  # noqa: F811
    """A row as written before #462: RFC envelope only, no generic fields."""
    person, _ = make_person(setup.actor, setup.center)
    envelope = encrypt_rfc(setup.actor.organization.pk, person.pk, SYNTHETIC_RFC)
    for part, value in vars(envelope).items():
        setattr(person, f"rfc_{part}", value)
    person.revision += 1
    person.save()
    return person


def test_backfill_copies_rfc_envelopes_byte_for_byte_without_a_revision_bump(setup):  # noqa: F811
    person = legacy_rfc_person(setup)
    revision = person.revision
    migration = importlib.import_module("accounts.migrations.0013_personnel_national_id_backfill")
    national_ids.type_for_country("MX")  # migration 0011 seeds it; a flushed test database not

    migration.backfill(None, SimpleNamespace(connection=connection))
    migration.backfill(None, SimpleNamespace(connection=connection))  # idempotent rerun

    person.refresh_from_db()
    assert person.national_id_type_id == "MX-RFC"
    assert person.revision == revision
    for part in ("ciphertext", "nonce", "wrapped_key"):
        assert bytes(getattr(person, f"national_id_{part}")) == bytes(
            getattr(person, f"rfc_{part}")
        )
    assert person.national_id_key_version == person.rfc_key_version
    assert person.national_id_fingerprint == person.rfc_fingerprint
    member = person.membership
    revealed = client_for(setup.actor).post(f"/api/v1/users/{member.user_id}/reveal-rfc/")
    assert revealed.data == {"rfc": SYNTHETIC_RFC}  # old purpose still authenticates the copy


def test_only_an_exact_copy_may_skip_the_revision(setup):  # noqa: F811
    person = legacy_rfc_person(setup)

    with (
        pytest.raises(DatabaseError, match="revision mismatch"),
        transaction.atomic(),
        connection.cursor() as cursor,
    ):
        cursor.execute(
            "UPDATE accounts_personnel SET national_id_type_id='MX-RFC', "
            "national_id_ciphertext=rfc_ciphertext, national_id_nonce=rfc_nonce, "
            "national_id_wrapped_key=rfc_wrapped_key, national_id_key_version=rfc_key_version, "
            "national_id_fingerprint=rfc_fingerprint, display_name='changed' WHERE id=%s",
            [person.pk],
        )


def test_unbackfilled_rows_still_reveal_through_the_legacy_fields(setup):  # noqa: F811
    person = legacy_rfc_person(setup)

    response = client_for(setup.actor).post(
        f"/api/v1/users/{person.membership.user_id}/reveal-national-id/"
    )

    assert response.data == {"national_id": SYNTHETIC_RFC, "type": "MX-RFC"}


@pytest.mark.parametrize("case", ["granted", "not_granted", "undefined"])
def test_export_releases_the_synthetic_id_only_with_authorization(monkeypatch, settings, case):
    context = export_context(monkeypatch)
    capture_bag(context, f"EXPORT-NATIONAL-{case}")
    protected_rfc(context, monkeypatch, settings)  # fake KMS; its RFC is replaced below
    Personnel.objects.filter(organization=context.actor.organization).update(
        rfc_ciphertext=b"",
        rfc_nonce=b"",
        rfc_wrapped_key=b"",
        rfc_key_version="",
        rfc_fingerprint="",
        revision=2,
    )
    move_to(context.actor.organization, "ZZ" if case != "undefined" else "GT")
    if case != "undefined":
        definition = synthetic_type()
        person = Personnel.objects.get(organization=context.actor.organization)
        envelope = national_ids.encrypt(
            definition, context.actor.organization.pk, person.pk, SYNTHETIC_ID
        )
        for part, value in vars(envelope).items():
            setattr(person, f"national_id_{part}", value)
        person.national_id_type = definition
        person.revision += 1
        person.save()
    if case == "granted":
        transfer_grant(context, fields=["national_id"])

    header, rows = build_export(
        context.actor,
        ExportRequest(
            "readings", AT.date(), AT.date(), "Synthetic recipient", purpose="uieb_shipment"
        ),
    )

    value, note = rows[0][header.index("operator_national_id")], rows[0][header.index("note")]
    assert "operator_rfc" not in header
    assert (value, note) == {
        "granted": (NORMALIZED_ID, ""),
        "not_granted": ("", "national_id_not_authorized"),
        "undefined": ("", "national_id_undefined"),
    }[case]
    assert ExportLog.objects.get().rfc_rows_released == int(case == "granted")


def test_transfer_authorization_names_the_field_by_country(zz):
    zz.profile.permission_codes.append("transfer_authorization.manage")
    zz.profile.save(update_fields=["permission_codes"])
    client = client_for(zz.actor)
    body = {
        "recipient_institution": "Synthetic recipient",
        "center_id": str(zz.center.pk),
        "valid_from": "2026-01-01T00:00:00Z",
        "valid_until": "2026-02-01T00:00:00Z",
        "reference": "Synthetic authorization",
    }

    alias = client.post("/api/v1/data-transfers/", {**body, "fields": ["rfc"]}, format="json")
    default = client.post("/api/v1/data-transfers/", body, format="json")

    assert alias.status_code == 400
    assert alias.data["fields"] == {
        "fields": [{"code": "unsupported_transfer_fields", "params": {}}]
    }
    assert default.status_code == 201, default.data
    assert default.data["fields"] == ["national_id"]
