"""Regression: GET /release-points/ answered 500 because its viewset had no version model."""

from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from geography.models import ReleasePoint, ReleasePointVersion
from tests.test_geography_b_11 import geography_setup


def _release_point(membership, quadrant, code, versions):
    point = ReleasePoint.objects.create(
        organization=membership.organization,
        created_by=membership.user,
        quadrant=quadrant,
        code=code,
    )
    for number, (location, days_ago) in enumerate(versions, start=1):
        ReleasePointVersion.objects.create(
            organization=membership.organization,
            created_by=membership.user,
            point=point,
            location=location,
            version=number,
            effective_from=timezone.now() - timedelta(days=days_ago),
        )
    return point


@pytest.mark.django_db
def test_list_and_detail_return_the_latest_version(api_client):
    membership, quadrant = geography_setup()
    api_client.force_authenticate(membership.user)
    point = _release_point(membership, quadrant, "RP-1", [([-99.0, 19.0], 3), ([-99.1, 19.1], 1)])

    listing = api_client.get("/api/v1/release-points/", {"quadrant": str(quadrant.pk)})
    detail = api_client.get(f"/api/v1/release-points/{point.pk}/")

    assert listing.status_code == 200
    assert listing.data["count"] == 1
    assert listing.data["results"][0]["current_version"]["version"] == 2
    assert detail.status_code == 200
    assert detail.data["current_version"]["version"] == 2


@pytest.mark.django_db
def test_captured_at_returns_the_version_in_force_then(api_client):
    membership, quadrant = geography_setup()
    api_client.force_authenticate(membership.user)
    _release_point(membership, quadrant, "RP-1", [([-99.0, 19.0], 3), ([-99.1, 19.1], 1)])
    captured_at = (timezone.now() - timedelta(days=2)).isoformat()

    listing = api_client.get("/api/v1/release-points/", {"captured_at": captured_at})

    assert listing.status_code == 200
    assert listing.data["results"][0]["current_version"]["version"] == 1


@pytest.mark.django_db
def test_list_query_count_does_not_grow_with_rows(api_client):
    membership, quadrant = geography_setup()
    api_client.force_authenticate(membership.user)
    _release_point(membership, quadrant, "RP-0", [([-99.0, 19.0], 1)])
    with CaptureQueriesContext(connection) as few:
        assert api_client.get("/api/v1/release-points/").status_code == 200
    for index in range(1, 6):
        _release_point(membership, quadrant, f"RP-{index}", [([-99.0, 19.0], 1)])
    with CaptureQueriesContext(connection) as many:
        assert api_client.get("/api/v1/release-points/").status_code == 200

    assert len(many) == len(few)
