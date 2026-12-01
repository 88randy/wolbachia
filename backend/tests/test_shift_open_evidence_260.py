"""`shift.open` declares `evidence_ids`; `uploads.linking` binds them like `fuel.load` (#260)."""

import uuid
from typing import Any

import pytest

from accounts.models import Device
from catalogs.models import CatalogItem
from field_sync.models import FieldEvent
from field_sync.permissions import FIELD_EVENT_SYNC
from organizations.models import Organization
from shifts.models import Motorcycle
from tests.conftest import MemberFactory
from tests.factories import MotorcycleFactory
from tests.fleet_support import grant_fleet_scope
from tests.shift_support import make_check_items, open_event
from tests.sync_support import Phone, make_phone
from tests.uploads_support import verified_upload
from uploads.limits import FIELD_UPLOAD
from uploads.models import AttachmentLink
from uploads.targets import declared_upload_ids

pytestmark = pytest.mark.django_db


@pytest.fixture
def phone(org_a: Organization, make_member: MemberFactory) -> Phone:
    granted = lambda *args, **kwargs: grant_fleet_scope(make_member(*args, **kwargs))  # noqa: E731
    return make_phone(granted, org_a, codes=(FIELD_EVENT_SYNC, FIELD_UPLOAD))


@pytest.fixture
def motorcycle(org_a: Organization) -> Motorcycle:
    return MotorcycleFactory(organization=org_a, code="M-03")


@pytest.fixture
def check_items(org_a: Organization) -> dict[str, CatalogItem]:
    return make_check_items(org_a)


def _open(phone: Phone, evidence: list[Any]) -> FieldEvent:
    sent = open_event("M-03", payload_evidence_ids=evidence)
    response = phone.sync([sent])
    assert response.status_code == 200, response.data
    assert response.data["results"][0]["status"] == "accepted"
    return FieldEvent.objects.get(pk=sent["id"])


@pytest.mark.parametrize("motorcycle_code", ["M-03", " M-03 "])
def test_a_declared_own_photo_is_linked_to_the_opening(
    phone: Phone,
    motorcycle: Motorcycle,
    check_items: dict[str, CatalogItem],
    motorcycle_code: str,
) -> None:
    upload = verified_upload(
        phone.organization, phone.user, device=Device.objects.get(pk=phone.device_id)
    )
    sent = open_event(motorcycle_code, payload_evidence_ids=[str(upload.public_id)])
    response = phone.sync([sent])
    assert response.data["results"][0]["status"] == "accepted"
    event = FieldEvent.objects.get(pk=sent["id"])
    assert declared_upload_ids(event) == {upload.public_id}
    assert AttachmentLink.objects.filter(upload=upload, field_event=event).exists()
    assert AttachmentLink.objects.get(upload=upload).field_event_id == event.pk


def test_foreign_and_unknown_ids_stay_declared_without_a_link_or_a_rejection(
    phone: Phone,
    motorcycle: Motorcycle,
    check_items: dict[str, CatalogItem],
    make_member: MemberFactory,
) -> None:
    other = make_phone(make_member, phone.organization)
    foreign = verified_upload(
        phone.organization, other.user, device=Device.objects.get(pk=other.device_id)
    )
    unknown = uuid.uuid4()
    event = _open(phone, [str(foreign.public_id), str(unknown)])
    assert declared_upload_ids(event) == {foreign.public_id, unknown}
    assert not AttachmentLink.objects.filter(upload=foreign).exists()


def test_a_malformed_or_oversized_declaration_is_invalid_payload(
    phone: Phone, motorcycle: Motorcycle, check_items: dict[str, CatalogItem]
) -> None:
    for bad in (["not-a-uuid"], [str(uuid.uuid4()) for _ in range(11)]):
        result = phone.sync([open_event("M-03", payload_evidence_ids=bad)]).data["results"][0]
        assert (result["status"], result["code"]) == ("rejected", "invalid_payload")


def test_an_opening_without_evidence_still_works(
    phone: Phone, motorcycle: Motorcycle, check_items: dict[str, CatalogItem]
) -> None:
    assert declared_upload_ids(_open_plain(phone)) == set()


def _open_plain(phone: Phone) -> FieldEvent:
    sent = open_event("M-03")
    assert phone.sync([sent]).data["results"][0]["status"] == "accepted"
    return FieldEvent.objects.get(pk=sent["id"])
