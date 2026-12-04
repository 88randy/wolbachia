"""#419: the schedule center filter and the assignment history, scoped and server-paged."""

from datetime import timedelta
from itertools import count
from unittest.mock import patch
from uuid import uuid4

import pytest
from rest_framework.test import APIClient

from geography.models import Quadrant
from organizations.models import Center
from scheduling.models import AssignmentVersion, ScheduledTask
from scheduling.services import AssignmentChange, change_assignment
from tests.query_budget import assert_constant_queries
from tests.test_scheduling_b_12 import NOW, WEEK, another_courier, planner_setup, planning_point

pytestmark = pytest.mark.django_db
SERIAL = count(1)
HISTORY = "/api/v1/quadrant-assignments/history/"


def other_center(planner, code="C-other"):
    center = Center.objects.create(organization=planner.member.organization, code=code, name=code)
    return Quadrant.objects.create(
        organization=planner.member.organization, center=center, code=f"Q-{code}"
    )


def place_task(quadrant, code):
    return ScheduledTask.objects.create(
        organization=quadrant.organization,
        point=planning_point(quadrant, code),
        action="place",
        due_date=WEEK,
    )


def test_schedule_center_filter_lists_only_that_center(api_client: APIClient) -> None:
    planner = planner_setup()
    elsewhere = other_center(planner)
    place_task(planner.quadrant, "P-here")
    place_task(elsewhere, "P-there")
    api_client.force_authenticate(planner.member.user)
    response = api_client.get(
        "/api/v1/schedule/", {"week": str(WEEK), "center": str(planner.quadrant.center_id)}
    )
    assert response.status_code == 200
    assert response.data["count"] == 1
    assert {row["center_id"] for row in response.data["results"]} == {
        str(planner.quadrant.center_id)
    }
    assert api_client.get("/api/v1/schedule/", {"week": str(WEEK)}).data["count"] == 2


def test_schedule_center_out_of_scope_or_foreign_is_opaque_404(api_client: APIClient) -> None:
    planner, foreign = planner_setup(), planner_setup()
    hidden = other_center(planner, "C-hidden")
    planner.member.scope = {
        "centers": {"mode": "selected", "ids": [str(planner.quadrant.center_id)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    planner.member.save(update_fields=["scope"])
    api_client.force_authenticate(planner.member.user)
    for center in [hidden.center_id, foreign.quadrant.center_id, uuid4()]:
        response = api_client.get("/api/v1/schedule/", {"week": str(WEEK), "center": str(center)})
        assert response.status_code == 404
        assert "fields" not in response.data


def test_schedule_center_filter_does_not_grow_with_rows(api_client: APIClient) -> None:
    planner = planner_setup()
    api_client.force_authenticate(planner.member.user)
    url = f"/api/v1/schedule/?week={WEEK}&center={planner.quadrant.center_id}"
    assert_constant_queries(
        api_client,
        url,
        lambda rows: [place_task(planner.quadrant, f"PB-{next(SERIAL)}") for _ in range(rows)],
    )


def move(planner, quadrant, courier, revision, minutes):
    with patch("scheduling.services.timezone.now", return_value=NOW + timedelta(minutes=minutes)):
        return change_assignment(planner.member, AssignmentChange(quadrant.pk, courier, revision))


def test_history_says_who_moved_which_quadrant_to_whom_newest_first(api_client: APIClient) -> None:
    planner = planner_setup()
    courier = another_courier(planner)
    move(planner, planner.quadrant, planner.member.user_id, 0, 1)
    move(planner, planner.quadrant, courier.user_id, 1, 2)
    move(planner, planner.quadrant, None, 2, 3)
    api_client.force_authenticate(planner.member.user)
    response = api_client.get(HISTORY, {"quadrant": str(planner.quadrant.pk), "page_size": 2})
    assert response.status_code == 200
    assert response.data["count"] == 3
    assert response.data["next"] is not None
    first, second = response.data["results"]
    assert (first["revision"], first["courier"], first["previous_courier"]) == (
        3,
        None,
        str(courier.user_id),
    )
    assert (second["courier"], second["previous_courier"]) == (
        str(courier.user_id),
        str(planner.member.user_id),
    )
    assert first["code"] == planner.quadrant.code
    assert first["created_by"] == str(planner.member.user_id)
    last = api_client.get(
        HISTORY, {"quadrant": str(planner.quadrant.pk), "page_size": 2, "page": 2}
    )
    assert last.data["results"][0]["previous_courier"] is None


def test_history_courier_matches_quadrants_given_and_taken(api_client: APIClient) -> None:
    planner = planner_setup()
    courier = another_courier(planner)
    second = Quadrant.objects.create(
        organization=planner.member.organization, center=planner.quadrant.center, code="Q-2"
    )
    move(planner, planner.quadrant, courier.user_id, 0, 1)
    move(planner, planner.quadrant, planner.member.user_id, 1, 2)
    move(planner, second, planner.member.user_id, 0, 3)
    api_client.force_authenticate(planner.member.user)
    revisions = [
        (row["code"], row["revision"])
        for row in api_client.get(HISTORY, {"courier": str(courier.user_id)}).data["results"]
    ]
    assert revisions == [(planner.quadrant.code, 2), (planner.quadrant.code, 1)]
    assert api_client.get(HISTORY, {"courier": str(uuid4())}).data["count"] == 0


def test_history_is_isolated_by_organization_center_and_quadrant(api_client: APIClient) -> None:
    planner, foreign = planner_setup(), planner_setup()
    hidden = other_center(planner, "C-hidden")
    for owner, quadrant in [
        (planner, planner.quadrant),
        (planner, hidden),
        (foreign, foreign.quadrant),
    ]:
        move(owner, quadrant, None, 0, 1)
    planner.member.scope = {
        "centers": {"mode": "selected", "ids": [str(planner.quadrant.center_id)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    planner.member.save(update_fields=["scope"])
    api_client.force_authenticate(planner.member.user)
    listed = api_client.get(HISTORY)
    assert [row["quadrant"] for row in listed.data["results"]] == [str(planner.quadrant.pk)]
    for params in [
        {"quadrant": str(hidden.pk)},
        {"quadrant": str(foreign.quadrant.pk)},
        {"center": str(hidden.center_id)},
        {"center": str(foreign.quadrant.center_id)},
    ]:
        assert api_client.get(HISTORY, params).status_code == 404
    assert api_client.get(HISTORY, {"courier": str(foreign.member.user_id)}).data["count"] == 0
    planner.member.profiles.clear()
    assert api_client.get(HISTORY).status_code == 403


def test_history_does_not_grow_with_rows(api_client: APIClient) -> None:
    planner = planner_setup()
    api_client.force_authenticate(planner.member.user)

    def add_rows(rows: int) -> None:
        for _ in range(rows):
            quadrant = Quadrant.objects.create(
                organization=planner.member.organization,
                center=planner.quadrant.center,
                code=f"QH-{next(SERIAL)}",
            )
            for version in (1, 2):
                AssignmentVersion.objects.create(
                    organization=planner.member.organization,
                    quadrant=quadrant,
                    courier=planner.member.user if version == 2 else None,
                    valid_from=NOW + timedelta(minutes=version),
                    version=version,
                    created_by=planner.member.user,
                )

    assert_constant_queries(api_client, f"{HISTORY}?page_size=50", add_rows)
