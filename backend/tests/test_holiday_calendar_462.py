"""#462 S5: holiday calendars (country sets + organization overlays) and business days."""

from datetime import date

import pytest
from django.db import DatabaseError, connection, transaction
from rest_framework.test import APIClient

from accounts.models import User
from core.exceptions import ImmutableRecordError
from holidays import business_days
from holidays.business_days import HolidayCalendarMissingError
from holidays.models import HolidayCalendarVersion
from holidays.services import save_version
from organizations.models import Organization
from platform_admin.services import grant_platform_admin
from tests.conftest import MemberFactory
from tests.factories import UserFactory

pytestmark = pytest.mark.django_db

ORG_URL = "/api/v1/holiday-calendars/"
PLATFORM_URL = "/api/v1/platform/holiday-calendars/"
DAYS_URL = "/api/v1/business-days/"


def _overlay(organization: Organization, day: date) -> None:
    save_version(
        UserFactory(),
        {
            "year": day.year,
            "expected_revision": 0,
            "dates": [{"date": day, "name_key": "", "name": "Fiesta local"}],
        },
        organization,
    )


# --- Service --------------------------------------------------------------------------------


def test_skips_weekends(org_a: Organization) -> None:
    assert business_days.add(org_a, date(2027, 1, 8), 1) == date(2027, 1, 11)  # Fri -> Mon


def test_zero_days_is_the_same_day(org_a: Organization) -> None:
    assert business_days.add(org_a, date(2027, 1, 9), 0) == date(2027, 1, 9)


def test_skips_seeded_rule_based_holiday(org_a: Organization) -> None:
    # First Monday of February 2027 (LFT art. 74 II) is Feb 1.
    assert business_days.add(org_a, date(2027, 1, 29), 1) == date(2027, 2, 2)


def test_crosses_the_year_boundary(org_a: Organization) -> None:
    # Dec 31 (1), Jan 1 holiday, Jan 2-3 weekend, Jan 4 (2), Jan 5 (3).
    assert business_days.add(org_a, date(2026, 12, 30), 3) == date(2027, 1, 5)


def test_twenty_business_days_like_arco(org_a: Organization) -> None:
    # Dec 25 and Jan 1 are holidays; four weekends in between.
    assert business_days.add(org_a, date(2026, 12, 14), 20) == date(2027, 1, 13)


def test_missing_year_fails_closed(org_a: Organization) -> None:
    with pytest.raises(HolidayCalendarMissingError) as error:
        business_days.add(org_a, date(2028, 12, 27), 5)
    assert error.value.year == 2029


def test_country_without_any_set_fails_closed(org_a: Organization) -> None:
    Organization.objects.filter(pk=org_a.pk).update(country="GT")
    org_a.refresh_from_db()
    with pytest.raises(HolidayCalendarMissingError):
        business_days.add(org_a, date(2027, 1, 8), 1)


def test_overlay_adds_local_holidays_only_to_its_organization(
    org_a: Organization, org_b: Organization
) -> None:
    _overlay(org_a, date(2027, 1, 4))

    assert business_days.add(org_a, date(2026, 12, 31), 1) == date(2027, 1, 5)
    assert business_days.add(org_b, date(2026, 12, 31), 1) == date(2027, 1, 4)


def test_new_country_revision_supersedes_the_previous_one(org_a: Organization) -> None:
    current = HolidayCalendarVersion.objects.get(country="MX", year=2027, revision=1)
    dates = [{**entry, "date": date.fromisoformat(entry["date"])} for entry in current.dates]
    extra = {"date": date(2027, 1, 4), "name_key": "holidays.name.testDay", "name": ""}
    save_version(
        UserFactory(),
        {"country": "MX", "year": 2027, "expected_revision": 1, "dates": [*dates, extra]},
    )
    assert business_days.add(org_a, date(2026, 12, 31), 1) == date(2027, 1, 5)


def test_versions_are_insert_only() -> None:
    row = HolidayCalendarVersion.objects.filter(country="MX").first()
    assert row is not None
    with pytest.raises(ImmutableRecordError):
        HolidayCalendarVersion.objects.filter(pk=row.pk).update(year=2030)
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            "UPDATE holidays_holidaycalendarversion SET year = 2030 WHERE id = %s", [row.pk]
        )


# --- Organization API -----------------------------------------------------------------------


def _client(user: User) -> APIClient:
    client = APIClient()
    client.force_login(user)
    return client


def test_list_shows_country_sets_and_own_overlays(
    org_a: Organization, org_b: Organization, make_member: MemberFactory
) -> None:
    _overlay(org_a, date(2027, 1, 4))
    _overlay(org_b, date(2027, 1, 6))
    user, _ = make_member(org_a, ["organization.read"])

    response = _client(user).get(ORG_URL)

    assert response.status_code == 200
    assert response.data["country"] == "MX"
    assert [row["year"] for row in response.data["national"]] == [2026, 2027, 2028]
    assert [row["dates"][0]["date"] for row in response.data["local"]] == ["2027-01-04"]


def test_overlay_create_needs_organization_update(
    org_a: Organization, make_member: MemberFactory
) -> None:
    body = {"year": 2027, "expected_revision": 0, "dates": [{"date": "2027-05-03", "name": "X"}]}
    reader, _ = make_member(org_a, ["organization.read"])
    admin, _ = make_member(org_a, ["organization.read", "organization.update"])

    assert _client(reader).post(ORG_URL, body, format="json").status_code == 403
    created = _client(admin).post(ORG_URL, body, format="json")
    assert created.status_code == 201
    assert created.data["revision"] == 1
    assert created.data["country"] == ""
    row = HolidayCalendarVersion.objects.get(pk=created.data["id"])
    assert row.organization_id == org_a.pk
    assert row.created_by_id == admin.pk
    # A stale revision is a conflict; the correction is revision 2.
    stale = _client(admin).post(ORG_URL, body, format="json")
    assert stale.status_code == 409
    assert stale.data["code"] == "holiday_calendar_conflict"


@pytest.mark.parametrize(
    ("dates", "field", "code"),
    [
        ([{"date": "2028-01-02", "name": "X"}], "dates", "holiday_date_outside_year"),
        (
            [{"date": "2027-01-02", "name": "X"}, {"date": "2027-01-02", "name": "Y"}],
            "dates",
            "holiday_date_duplicate",
        ),
        ([{"date": "2027-01-02"}], "dates.0.name", "required"),
        ([{"date": "2027-01-02", "name_key": "Not A Key"}], "dates.0.name_key", "invalid"),
    ],
)
def test_overlay_validation(
    org_a: Organization, make_member: MemberFactory, dates: list[object], field: str, code: str
) -> None:
    admin, _ = make_member(org_a, ["organization.update"])
    body = {"year": 2027, "expected_revision": 0, "dates": dates}

    response = _client(admin).post(ORG_URL, body, format="json")

    assert response.status_code == 400
    assert response.data["fields"][field][0]["code"] == code


def test_overlay_ignores_an_organization_in_the_body(
    org_a: Organization, org_b: Organization, make_member: MemberFactory
) -> None:
    admin, _ = make_member(org_a, ["organization.update"])
    body = {
        "year": 2027,
        "expected_revision": 0,
        "organization": str(org_b.pk),
        "country": "GT",
        "dates": [{"date": "2027-05-03", "name": "X"}],
    }

    response = _client(admin).post(ORG_URL, body, format="json")

    assert response.status_code == 201
    row = HolidayCalendarVersion.objects.get(pk=response.data["id"])
    assert (row.organization_id, row.country) == (org_a.pk, "")


def test_business_days_endpoint(org_a: Organization, make_member: MemberFactory) -> None:
    user, _ = make_member(org_a, ["organization.read"])

    response = _client(user).get(DAYS_URL, {"from": "2026-12-30", "add": 3})

    assert response.status_code == 200
    assert response.data == {"from": "2026-12-30", "add": 3, "date": "2027-01-05"}


def test_business_days_missing_year_is_409(org_a: Organization, make_member: MemberFactory) -> None:
    user, _ = make_member(org_a, ["organization.read"])

    response = _client(user).get(DAYS_URL, {"from": "2028-12-27", "add": 5})

    assert response.status_code == 409
    assert response.data["code"] == "holiday_calendar_missing"
    assert response.data["blocked_by"][0]["params"] == {"year": 2029}


def test_business_days_needs_read_permission(
    org_a: Organization, make_member: MemberFactory
) -> None:
    user, _ = make_member(org_a, [])
    assert _client(user).get(DAYS_URL, {"from": "2027-01-04", "add": 1}).status_code == 403
    assert APIClient().get(DAYS_URL, {"from": "2027-01-04", "add": 1}).status_code == 401


def test_business_days_validates_its_query(org_a: Organization, make_member: MemberFactory) -> None:
    user, _ = make_member(org_a, ["organization.read"])
    response = _client(user).get(DAYS_URL, {"from": "nope", "add": 400})
    assert response.status_code == 400
    assert set(response.data["fields"]) == {"from", "add"}


# --- Platform API ---------------------------------------------------------------------------


def test_platform_sets_need_a_platform_admin(
    org_a: Organization, make_member: MemberFactory
) -> None:
    admin, _ = make_member(org_a, ["organization.read", "organization.update", "role.update"])
    body = {"country": "GT", "year": 2027, "expected_revision": 0, "dates": []}

    assert _client(admin).get(PLATFORM_URL).status_code == 403
    assert _client(admin).post(PLATFORM_URL, body, format="json").status_code == 403


def test_platform_admin_adds_a_country_year(org_a: Organization) -> None:
    platform_user = UserFactory()
    grant_platform_admin(platform_user)
    client = _client(platform_user)
    body = {
        "country": "MX",
        "year": 2029,
        "expected_revision": 0,
        "dates": [{"date": "2029-01-01", "name_key": "holidays.name.newYear"}],
    }

    created = client.post(PLATFORM_URL, body, format="json")

    assert created.status_code == 201
    assert created.data["country"] == "MX"
    listed = client.get(PLATFORM_URL, {"country": "MX"})
    assert [row["year"] for row in listed.data] == [2026, 2027, 2028, 2029]
    # 2029 now exists, so the deadline no longer fails closed.
    assert business_days.add(org_a, date(2028, 12, 29), 1) == date(2029, 1, 2)
    assert client.post(PLATFORM_URL, {**body, "country": "mx"}, format="json").status_code == 400
