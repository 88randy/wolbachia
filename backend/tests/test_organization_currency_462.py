"""#462 S4 organization currency.

* Default MXN, ISO 4217 validation, /me/ field: test_currency_defaults_validates_and_ships_in_me.
* Change needs a reason, is logged, versioned and isolated: test_change_currency_is_logged.
* Fuel mismatch refused; offline drafts judged at device_time: test_fuel_currency_follows_device_time.
"""

import uuid
from datetime import timedelta

import pytest
from django.core.exceptions import ValidationError
from django.db import DatabaseError, connection, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from fleet.models import FuelLoad
from organizations.currency import CurrencyChangeRequest, change_currency, currency_at
from organizations.models import ConfigurationRevision, CurrencyChange
from organizations.services import AdminSpec, OrganizationSpec, bootstrap_organization
from organizations.validators import validate_currency_code
from tests.factories import MotorcycleFactory
from tests.shift_support import make_check_items, open_event
from tests.sync_support import event, make_phone

pytestmark = pytest.mark.django_db


def _admin(slug):
    organization, user = bootstrap_organization(
        OrganizationSpec("Currency", slug, "MX", "UTC"),
        AdminSpec(f"admin-{slug}", f"admin-{slug}@example.test"),
    )
    client = APIClient()
    client.force_authenticate(user)
    return organization, user, client


def test_currency_defaults_validates_and_ships_in_me():
    organization, _, client = _admin("cur-me")
    assert organization.currency == "MXN"
    for code in ("MXN", "USD", "EUR", "STN", "ZWG"):
        validate_currency_code(code)
    for code in ("ABC", "mxn", "XX", "SLL"):
        with pytest.raises(ValidationError):
            validate_currency_code(code)
    me = client.get("/api/v1/me/")
    assert me.status_code == 200
    assert me.data["organization"]["currency"] == "MXN"
    assert client.get("/api/v1/organization/").data["currency"] == "MXN"


def test_change_currency_is_logged_versioned_and_needs_a_reason():
    organization, user, client = _admin("cur-log")
    _, _, other_client = _admin("cur-other")
    url = "/api/v1/organization/currency/"
    revision = organization.revision
    short = client.post(
        url, {"expected_revision": revision, "currency": "USD", "reason": "no"}, format="json"
    )
    assert short.status_code == 400
    assert short.data["fields"]["reason"][0]["code"] == "min_length"
    unknown = client.post(
        url, {"expected_revision": revision, "currency": "ABC", "reason": "Moved"}, format="json"
    )
    assert unknown.data["fields"]["currency"][0]["code"] == "invalid_currency"
    same = client.post(
        url, {"expected_revision": revision, "currency": "MXN", "reason": "Moved"}, format="json"
    )
    assert same.data["fields"]["currency"][0]["code"] == "currency_unchanged"
    changed = client.post(
        url,
        {"expected_revision": revision, "currency": "USD", "reason": "Operation moved"},
        format="json",
    )
    assert changed.status_code == 200, changed.data
    assert (changed.data["currency"], changed.data["revision"]) == ("USD", revision + 1)
    stale = client.post(
        url, {"expected_revision": revision, "currency": "EUR", "reason": "Again"}, format="json"
    )
    assert stale.status_code == 409
    log = CurrencyChange.objects.get(organization=organization)
    assert (log.previous_currency, log.currency, log.reason, log.created_by) == (
        "MXN",
        "USD",
        "Operation moved",
        user,
    )
    snapshots = ConfigurationRevision.objects.filter(
        organization=organization, kind="organization"
    ).order_by("revision")
    assert [row.snapshot["currency"] for row in snapshots] == ["MXN", "USD"]
    # Another organization is untouched and cannot see the log.
    assert other_client.get("/api/v1/organization/").data["currency"] == "MXN"
    assert not CurrencyChange.objects.exclude(organization=organization).exists()
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute("UPDATE organizations_currencychange SET reason = 'x'")


def test_change_currency_requires_organization_update(org_a, make_member):
    user, _ = make_member(org_a, ("organization.read",))
    client = APIClient()
    client.force_authenticate(user)
    response = client.post(
        "/api/v1/organization/currency/",
        {"expected_revision": org_a.revision, "currency": "USD", "reason": "Not allowed"},
        format="json",
    )
    assert response.status_code == 403
    org_a.refresh_from_db()
    assert org_a.currency == "MXN"


def _fuel(shift_id, code, km, currency, device_time):
    return event(
        type="fuel.load",
        shift_id=str(shift_id),
        device_time=device_time.isoformat(),
        payload={
            "motorcycle_id": code,
            "litres": "1.000",
            "amount": "25.00",
            "currency": currency,
            "odometer_km": km,
            "receipt_upload_id": None,
            "is_full_refill": False,
        },
    )


def test_fuel_currency_follows_device_time(org_a, make_member):
    from tests.fleet_support import grant_fleet_scope

    make_check_items(org_a)
    motorcycle = MotorcycleFactory(organization=org_a)
    phone = make_phone(
        lambda *a, **k: grant_fleet_scope(make_member(*a, **k)),
        org_a,
        codes=("field_event.sync",),
    )
    shift_id = uuid.uuid4()
    before = timezone.now() - timedelta(minutes=5)
    phone.sync([open_event(motorcycle.code, shift_id, device_time=before.isoformat())])
    admin, _ = make_member(org_a, ("organization.update",))
    org_a.refresh_from_db()
    change_currency(org_a, CurrencyChangeRequest(admin, org_a.revision, "USD", "Moved north"))
    org_a.refresh_from_db()
    after = timezone.now() + timedelta(seconds=1)
    assert currency_at(org_a, before) == "MXN"
    assert currency_at(org_a, after) == "USD"

    # A draft captured offline before the change keeps its currency and is accepted.
    old_draft = _fuel(shift_id, motorcycle.code, 12001, "MXN", before + timedelta(minutes=1))
    # After the change, only the new currency is accepted.
    stale = _fuel(shift_id, motorcycle.code, 12002, "MXN", after)
    current = _fuel(shift_id, motorcycle.code, 12003, "USD", after)
    results = phone.sync([old_draft, stale, current]).data["results"]
    assert [row["status"] for row in results] == ["accepted", "rejected", "accepted"]
    assert results[1]["code"] == "fuel_currency_mismatch"
    assert results[1]["params"] == {"currency": "USD"}
    # Past events keep their currency; nothing is converted.
    assert FuelLoad.objects.get(event_id=old_draft["id"]).currency == "MXN"
    assert FuelLoad.objects.get(event_id=current["id"]).currency == "USD"
    assert not FuelLoad.objects.filter(event_id=stale["id"]).exists()
