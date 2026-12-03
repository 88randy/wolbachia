"""supplies2 (#332): real scoped lot code, supply/unit labels and expiry on each bundle line."""

from dataclasses import replace
from datetime import UTC, date, datetime
from uuid import uuid4

import pytest

from tests.test_inventory_allocations_b_10 import allocation  # noqa: F401  (fixture)

BOOTSTRAP = "/api/v1/field/bootstrap/"
METADATA = ("lot_code", "supply_name", "unit_version_label", "expiry_date", "expiry_state")


def _line(response):
    (row,) = response.data["supplies"]
    (line,) = row["lines"]
    return line


@pytest.mark.django_db
def test_bundle_and_change_publish_real_lot_metadata(allocation, void_catalog):  # noqa: F811
    from field_sync.models import CourierChange
    from field_sync.producers import get_producer

    context = allocation.context
    assert get_producer("supplies").schema_version == 2
    response = allocation.phone.client.get(BOOTSTRAP)
    assert response.status_code == 200
    line = _line(response)
    assert {key: line[key] for key in METADATA} == {
        "lot_code": context.lot.code,
        "supply_name": context.supply_version.label,
        "unit_version_label": context.supply_version.label,
        "expiry_date": None,
        # The synthetic supply is explicitly configured non-expiring and non-biological.
        "expiry_state": "not_applicable",
    }
    # The plan quantity stays the plan; no stock or remaining figure is published.
    assert line["quantity"] == "10.000000"
    assert not {"stock", "remaining", "available"} & line.keys()
    change = CourierChange.objects.filter(
        courier=allocation.phone.user, kind="supplies", resource_id=str(allocation.assignment_id)
    ).last()
    (changed,) = change.payload["lines"]
    assert {key: changed[key] for key in METADATA} == {key: line[key] for key in METADATA}


def _version(**values):
    from inventory.models import Lot, LotVersion, SupplyTypeVersion

    supply = SupplyTypeVersion(
        label="Synthetic",
        expiry_required=values.pop("expiry_required", False),
        is_biological=values.pop("is_biological", False),
    )
    return LotVersion(
        lot=Lot(code="L-1"),
        supply_version=supply,
        timezone="America/Mexico_City",
        **values,
    )


@pytest.mark.parametrize(
    ("version", "expected"),
    [
        (None, (None, "unknown")),
        (_version(), (None, "not_applicable")),
        (_version(expiry_required=None), (None, "unknown")),
        (_version(expiry_required=True), (None, "unknown")),
        # Biological material without a recorded expiry is never "does not apply".
        (_version(is_biological=True), (None, "unknown")),
        (_version(expiry_date=date(2026, 12, 9)), (date(2026, 12, 9), "known")),
        # A calendar expiry ends at the following local midnight: the last valid day is the 9th.
        (
            _version(expires_at=datetime(2026, 12, 10, 6, 0, tzinfo=UTC)),
            (date(2026, 12, 9), "known"),
        ),
        (
            _version(expires_at=datetime(2026, 12, 10, 1, 0, tzinfo=UTC), is_biological=True),
            (date(2026, 12, 9), "known"),
        ),
    ],
)
def test_expiry_distinguishes_unknown_from_not_applicable(version, expected):
    from inventory.allocations.producers import _expiry

    assert _expiry(version) == expected


@pytest.mark.django_db
def test_legacy_supplies1_etag_and_cursor_force_a_full_rebootstrap(
    allocation,  # noqa: F811
    void_catalog,
    monkeypatch,
):
    from field_sync import producers

    current = producers.PRODUCERS["supplies"]
    # The ETag/cursor a phone kept from the supplies1 producer (the boundary is the version).
    monkeypatch.setitem(producers.PRODUCERS, "supplies", replace(current, schema_version=1))
    legacy = allocation.phone.client.get(BOOTSTRAP)
    assert legacy.status_code == 200
    monkeypatch.setitem(producers.PRODUCERS, "supplies", current)

    stale = allocation.phone.sync([], cursor=legacy.data["cursor"])
    assert (stale.status_code, stale.data["code"]) == (400, "invalid_cursor")
    recovered = allocation.phone.client.get(BOOTSTRAP, HTTP_IF_NONE_MATCH=legacy["ETag"])
    # A legacy ETag never yields 304: the new body and cursor arrive together.
    assert recovered.status_code == 200
    assert recovered["ETag"] != legacy["ETag"]
    assert _line(recovered)["lot_code"] == allocation.context.lot.code
    assert _line(recovered)["expiry_state"] == "not_applicable"
    assert allocation.phone.sync([], cursor=recovered.data["cursor"]).status_code == 200


@pytest.mark.django_db
def test_other_couriers_and_organizations_never_receive_the_metadata(
    allocation,  # noqa: F811
    void_catalog,
    org_b,
    make_member,
):
    from inventory.allocations.permissions import RECEIVE_OWN, RECONCILE_OWN
    from tests.inventory_support import allow_all
    from tests.sync_support import make_phone

    codes = ("field_event.sync", "field.bootstrap", RECEIVE_OWN, RECONCILE_OWN)
    own = allocation.phone.client.get(BOOTSTRAP)
    assert _line(own)["lot_code"] == allocation.context.lot.code
    for organization in (allocation.context.lot.organization, org_b):
        other = make_phone(make_member, organization, codes)
        allow_all(other.user.memberships.get(organization=organization))
        response = other.client.get(BOOTSTRAP)
        assert response.status_code == 200
        assert response.data["supplies"] == []
        assert allocation.context.lot.code not in str(response.data)


@pytest.mark.django_db
def test_revoked_scope_removes_the_readable_metadata(allocation, void_catalog):  # noqa: F811
    member = allocation.context.member
    elsewhere = {
        "centers": {"mode": "selected", "ids": [str(uuid4())]},
        "quadrants": {"mode": "all", "ids": []},
    }
    before = allocation.phone.client.get(BOOTSTRAP)
    assert _line(before)["lot_code"] == allocation.context.lot.code
    member.scope = elsewhere
    member.save(update_fields=["scope"])
    for profile in member.profiles.all():
        profile.scope = elsewhere
        profile.save(update_fields=["scope"])
    after = allocation.phone.client.get(BOOTSTRAP)
    assert after.status_code == 200
    assert after.data["supplies"] == []
    assert allocation.context.lot.code not in str(after.data["supplies"])
    stale = allocation.phone.sync([], cursor=before.data["cursor"])
    assert (stale.status_code, stale.data["code"]) == (400, "invalid_cursor")
