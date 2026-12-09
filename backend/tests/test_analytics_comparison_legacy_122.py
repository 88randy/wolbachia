"""Legacy W56 keeps its wire shape while publishing only visible, eligible lab counts."""

from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from lab.models import LabNumericDisclosure
from organizations.models import Profile
from tests.lab_support import AT, actor_with_codes, capture_bag, lab_context
from tests.test_analytics_entomology_38 import count_bag
from tests.test_core_b_27 import make_center, make_point, member_with

URL = "/api/v1/analytics/comparison/"
READ = "analytics.entomology.read"
WINDOW = {
    "indicator": "eggs_per_ovitrap",
    "date_from": "2026-02-02",
    "date_to": "2026-02-08",
}


@pytest.mark.django_db
def test_legacy_lab_average_uses_the_same_eligible_counts_in_both_periods(
    api_client, monkeypatch, make_member
):
    context = lab_context(monkeypatch)
    count_bag(context, "CMP-ZERO", 0)
    count_bag(context, "CMP-SIX", 6)
    excluded = count_bag(context, "CMP-EXCLUDED", 100, is_lagged=True)
    capture_bag(context, "CMP-MISSING", new_source=True)
    monkeypatch.setattr("tests.ovitrap_support.CAPTURED", AT - timedelta(weeks=1))
    count_bag(context, "CMP-PREVIOUS-FOUR", 4)
    count_bag(context, "CMP-PREVIOUS-ZERO", 0)
    previous_excluded = count_bag(context, "CMP-PREVIOUS-EXCLUDED", 99, is_lagged=True)
    reader = actor_with_codes(context, make_member, (READ,))
    api_client.force_authenticate(reader.user)

    response = api_client.get(URL, {**WINDOW, "group_by": "quadrant"})

    assert response.status_code == 200
    body = response.json()
    assert body["indicator"] == "eggs_per_ovitrap"
    assert (body["previous_from"], body["previous_to"]) == ("2026-01-26", "2026-02-01")
    assert len(body["rows"]) == 1
    row = body["rows"][0]
    assert (row["numerator"], row["denominator"], row["value"]) == (6, 2, 3)
    assert (row["previous_value"], row["delta"]) == (2, 1)
    disclosures = LabNumericDisclosure.objects.filter(created_by=reader.user)
    assert disclosures.count() == 4
    assert not disclosures.filter(count__bag__in=[excluded, previous_excluded]).exists()


@pytest.mark.django_db
def test_legacy_comparison_hides_blind_groups_and_retains_actual_numeric_disclosure(
    api_client, monkeypatch, make_member
):
    context = lab_context(monkeypatch)
    # #431: counts owing an open independent recount stay unpublished to a reader who may be
    # drawn for it (recount.create), drawn or not; a reader who cannot be drawn sees them.
    current = count_bag(context, "CMP-BLIND-CURRENT", 12, has_eggs=False)
    monkeypatch.setattr("tests.ovitrap_support.CAPTURED", AT - timedelta(weeks=1))
    previous = count_bag(context, "CMP-BLIND-PREVIOUS", 4, has_eggs=False)
    _quadrant, context.field.point = make_point(
        context.actor.organization,
        make_center(context.actor.organization, "CMP-PREVIOUS-ONLY"),
        "CMP-PREVIOUS-ONLY",
    )
    count_bag(context, "CMP-PREVIOUS-NOT-RETURNED", 99)
    blind = actor_with_codes(context, make_member, (READ, "recount.create"))
    api_client.force_authenticate(blind.user)

    hidden = api_client.get(URL, WINDOW)

    assert hidden.status_code == 200
    assert hidden.json()["rows"] == []
    assert not LabNumericDisclosure.objects.filter(created_by=blind.user).exists()
    reader = actor_with_codes(context, make_member, (READ,))
    api_client.force_authenticate(reader.user)
    visible = api_client.get(URL, WINDOW)
    assert visible.status_code == 200
    assert visible.json()["rows"][0]["value"] == 12
    assert visible.json()["rows"][0]["previous_value"] == 4
    disclosed_bags = set(
        LabNumericDisclosure.objects.filter(created_by=reader.user).values_list(
            "count__bag_id", flat=True
        )
    )
    assert disclosed_bags == {current.pk, previous.pk}
    profile = Profile.objects.get(memberships__user=reader.user)
    profile.permission_codes.append("recount.create")
    profile.save(update_fields=["permission_codes"])
    assert api_client.get(URL, WINDOW).json()["rows"][0]["value"] == 12
    with CaptureQueriesContext(connection) as first_queries:
        api_client.get(URL, WINDOW)
    count_bag(context, "CMP-GROWTH", 8)
    api_client.get(URL, WINDOW)
    with CaptureQueriesContext(connection) as grown_queries:
        again = api_client.get(URL, WINDOW)
    assert again.status_code == 200
    assert len(grown_queries) == len(first_queries)
    assert len(grown_queries) <= 40


@pytest.mark.django_db
@pytest.mark.parametrize(("day", "field"), [("0001-01-01", "date_from"), ("9999-12-31", "date_to")])
def test_legacy_comparison_calendar_limits_return_coded_errors(
    api_client, make_member, org_a, day, field
):
    api_client.force_authenticate(member_with(make_member, org_a, (READ,)))

    response = api_client.get(URL, {"date_from": day, "date_to": day})

    assert response.status_code == 400
    assert response.json()["fields"][field][0]["code"] == "out_of_range"
