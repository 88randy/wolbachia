"""#457: the larval dashboard sums live raw counts; scope, voids, adoption and query budget."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from lab.larval.permissions import ADMIN_CODES
from organizations.models import all_scope
from tests.test_core_b_27 import member_with
from tests.test_lab_larval_119 import (
    ALL_METRICS,
    MODULE,
    SURVEYS,
    create,
    enable,
    make_quadrant,
)

pytestmark = pytest.mark.django_db

URL = "/api/v1/dashboards/larval/"
RANGE = {"date_from": "2026-01-19", "date_to": "2026-02-01", "granularity": "week"}
# Second survey: 60 houses, 9 positive; 45 containers, 9 positive; 23 pupae in 7 houses.
SECOND = {
    "surveyed_on": "2026-01-28",
    "houses_inspected": 60,
    "houses_positive": 9,
    "containers_inspected": 45,
    "containers_positive": 9,
    "total_pupae": 23,
    "houses_positive_pupae": 7,
}


@pytest.fixture
def setup(api_client, org_a, make_member):
    user = member_with(make_member, org_a, ADMIN_CODES)
    api_client.force_authenticate(user)
    center, quadrant = make_quadrant(org_a, "a")
    return api_client, org_a, center, quadrant


def figures(body):
    return {k: (v["numerator"], v["denominator"], v["value"], v["reason"]) for k, v in body.items()}


def test_exact_sums_by_epi_week_with_void_and_empty_week(setup):
    client, _, _, quadrant = setup
    enable(client, ALL_METRICS)
    create(client, quadrant)
    create(client, quadrant, **SECOND)
    doomed = create(client, quadrant, surveyed_on="2026-01-29").json()
    voided = client.post(
        f"{SURVEYS}{doomed['id']}/void/", {"reason": "entered twice by mistake"}, format="json"
    )
    assert voided.status_code == 204
    create(client, quadrant, surveyed_on="2026-02-09")  # outside the range

    body = client.get(URL, RANGE).json()

    # Sums: houses 100, positive 15, containers 100, positive 20, pupae 40, pupae houses 12.
    # Never the mean of per-survey indices (42.5 and 38.3).
    assert figures(body["figures"]) == {
        "ipp": (40, 100, 40.0, None),
        "icpp": (12, 100, 12.0, None),
        "icp": (15, 100, 15.0, None),
        "irp": (20, 100, 20.0, None),
        "breteau": (20, 100, 20.0, None),
    }
    assert (body["surveys"], body["voided"]) == (2, 1)
    assert body["module"] == {"enabled": True, "adopted_metrics": ALL_METRICS}
    assert [(p["period"], p["epi_week"], p["surveys"]) for p in body["series"]] == [
        ("2026-01-19", "2026-W04", 0),
        ("2026-01-26", "2026-W05", 2),
    ]
    empty, full = body["series"]
    assert {(f["value"], f["reason"]) for f in empty["figures"].values()} == {
        (None, "zero_denominator")
    }
    assert figures(full["figures"]) == figures(body["figures"])
    assert full["figures"]["ipp"]["unit"] == "pupae_per_100_houses"
    assert full["figures"]["ipp"]["link_filters"] == {
        "date_from": "2026-01-26",
        "date_to": "2026-02-01",
    }
    assert body["figures"]["ipp"]["partial"] is False


def test_unadopted_metrics_are_pending_never_a_number(setup):
    client, _, _, quadrant = setup
    create(client, quadrant)  # disabled module: the dashboard still reads history
    client.post(MODULE, {"enabled": False}, format="json")

    body = client.get(URL, RANGE).json()

    assert body["module"]["enabled"] is False
    assert body["surveys"] == 0
    enable(client)
    create(client, quadrant)
    body = client.get(URL, RANGE).json()
    assert figures(body["figures"]) == {
        "ipp": (17, 40, 42.5, None),
        "icpp": (5, 40, 12.5, None),
        "icp": (6, 40, None, "protocol_not_verified"),
        "irp": (11, 55, None, "protocol_not_verified"),
        "breteau": (11, 40, None, "protocol_not_verified"),
    }


def test_scope_organization_isolation_and_unknown_filters(api_client, org_a, org_b, make_member):
    admin = member_with(make_member, org_a, ADMIN_CODES)
    api_client.force_authenticate(admin)
    center_one, quadrant_one = make_quadrant(org_a, "one")
    _, quadrant_two = make_quadrant(org_a, "two")
    enable(api_client, ALL_METRICS)
    create(api_client, quadrant_one)
    create(api_client, quadrant_two, **SECOND)
    scoped = {
        "centers": {"mode": "selected", "ids": [str(center_one.pk)]},
        "quadrants": {"mode": "selected", "ids": [str(quadrant_one.pk)]},
    }
    limited = member_with(make_member, org_a, ADMIN_CODES, scoped)
    other_org = member_with(make_member, org_b, ADMIN_CODES, all_scope())
    nobody = member_with(make_member, org_a, ())

    assert api_client.get(URL, RANGE).json()["surveys"] == 2
    api_client.force_authenticate(limited)
    body = api_client.get(URL, RANGE).json()
    assert (body["surveys"], body["figures"]["ipp"]["value"]) == (1, 42.5)
    assert api_client.get(URL, {**RANGE, "quadrant": str(quadrant_two.pk)}).status_code == 404
    api_client.force_authenticate(other_org)
    assert api_client.get(URL, RANGE).json()["surveys"] == 0
    assert api_client.get(URL, {**RANGE, "quadrant": str(quadrant_one.pk)}).status_code == 404
    api_client.force_authenticate(nobody)
    assert api_client.get(URL, RANGE).status_code == 403


def test_query_count_is_constant(setup):
    client, _, _, quadrant = setup
    enable(client, ALL_METRICS)

    def measure():
        with CaptureQueriesContext(connection) as context:
            assert client.get(URL, RANGE).status_code == 200
        return len(context.captured_queries)

    for day in range(19, 21):
        create(client, quadrant, surveyed_on=f"2026-01-{day}")
    measure()
    few = measure()
    for day in range(21, 29):
        create(client, quadrant, surveyed_on=f"2026-01-{day}")
    assert measure() == few
