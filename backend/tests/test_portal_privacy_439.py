"""Public disclosure thresholds, shared effective laboratory facts and cross-route margins."""

from datetime import timedelta
from uuid import uuid4

import pytest

from geography.models import QuadrantVersion
from lab.access import LabTarget
from lab.models import EggCountAttempt
from ovitraps.models import OvitrapReading
from privacy import portal
from privacy.portal_config import PortalPolicy
from privacy.suppression import Cell, suppressed_cells
from tests.factories import FieldEventFactory
from tests.lab_support import AT, capture_bag, command, lab_context
from tests.ovitrap_support import envelope, ingest
from tests.portal_support import configure_portal
from tests.releases_support import (
    GEOMETRY,
    accept_release,
    additional_release_task,
    release_capture,
    release_setup,
)
from tests.test_analytics_entomology_38 import authenticate, count_bag
from tests.test_core_b_27 import make_center, make_point

K10 = PortalPolicy(revision=1, enabled=True, min_cell=10)


def test_suppression_protects_both_matrix_margins_without_hiding_safe_cells():
    cells = [Cell("week-1", "A", 9), Cell("week-1", "B", 12), Cell("week-2", "A", 14)]

    assert suppressed_cells(cells, 10) == {(cell.period, cell.area) for cell in cells}
    assert suppressed_cells([Cell("week-1", "A", 10)], 10) == set()
    assert suppressed_cells([Cell("week-1", "A", 0)], 10) == set()


def add_release(context, original, index):
    task = additional_release_task(context, f"PORTAL-P-{index}")
    return accept_release(
        context, release_capture(context, task_id=task["task_id"], quantity="0.1")
    )


def legacy_reading(reading, status="accepted"):
    """Retained legacy effects may exist independently of current ingest's duplicate guard."""
    source = FieldEventFactory(
        organization=reading.organization,
        created_by=reading.created_by,
        device=reading.event.device,
        type="ovitrap.check",
        status=status,
        status_code="clock_skew" if status == "in_review" else "accepted",
    )
    fields = {
        field.attname: getattr(reading, field.attname)
        for field in OvitrapReading._meta.concrete_fields
        if field.name not in {"id", "created_at", "event"}
    }
    return OvitrapReading.objects.create(id=uuid4(), event=source, **fields)


@pytest.mark.django_db(transaction=True)
def test_nine_and_ten_release_tasks_share_one_disclosure_decision_across_routes(
    api_client, org_a, make_member, monkeypatch, settings, tmp_path
):
    context = release_setup(org_a, make_member, monkeypatch, settings, tmp_path)
    first = accept_release(context, release_capture(context, quantity="0.1"))
    for index in range(1, 9):
        add_release(context, first, index)
    configure_portal(org_a, indicators=list(portal.PORTAL_INDICATORS))
    prefix = f"/api/v1/portal/{org_a.slug}/"

    home = api_client.get(prefix).json()["indicators"]
    week = api_client.get(prefix + "releases-by-week/").json()["rows"][0]
    area = api_client.get(prefix + "coverage/").json()["areas"][0]
    assert home["values"]["releases_total"] is None
    assert home["suppressed"]["releases_total"] is True
    assert week["releases"] is week["quantity"] is area["releases"] is None
    assert week["suppressed"] is area["suppressed"] is True
    add_release(context, first, 9)

    home = api_client.get(prefix).json()["indicators"]
    assert home["values"]["releases_total"] == 10
    assert home["suppressed"]["releases_total"] is False
    assert api_client.get(prefix + "releases-by-week/").json()["rows"][0]["releases"] == 10
    assert api_client.get(prefix + "coverage/").json()["areas"][0]["releases"] == 10
    assert home["suppression_policy_version"]


@pytest.mark.django_db
def test_reading_threshold_counts_distinct_ovitraps_and_ignores_unapplied_or_voided_sources(
    api_client, monkeypatch
):
    context = lab_context(monkeypatch)
    bags = [
        capture_bag(context, f"PORTAL-NINE-{index}", new_source=index > 0) for index in range(9)
    ]
    organization = context.actor.organization
    configure_portal(organization, indicators=["readings_total"])
    public_url = f"/api/v1/portal/{organization.slug}/"
    result = api_client.get(public_url).json()["indicators"]
    assert result["values"]["readings_total"] is None
    assert result["suppressed"]["readings_total"] is True
    repeated = legacy_reading(bags[0].reading)
    assert (
        portal.indicators(organization, K10, ["readings_total"])["values"]["readings_total"] is None
    )
    capture_bag(context, "PORTAL-TEN", new_source=True)
    assert api_client.get(public_url).json()["indicators"]["values"]["readings_total"] == 11
    # These legacy rows intentionally have no review effect receipt; a source row is not authority.
    legacy_reading(repeated, status="in_review")
    voided = capture_bag(context, "PORTAL-VOID", new_source=True)
    sent = envelope(
        context.field,
        "record.void",
        voids_event_id=voided.event_id,
        payload={"reason_code": "other", "reason": "Synthetic portal disclosure correction"},
    )
    assert ingest(context.field, sent).status == "accepted"
    assert (
        portal.indicators(organization, K10, ["readings_total"])["values"]["readings_total"] == 11
    )


@pytest.mark.django_db
def test_public_positivity_reuses_w53_current_nonexcluded_laboratory_counts(
    api_client, monkeypatch
):
    context = lab_context(monkeypatch)
    for index in range(10):
        count_bag(context, f"PORTAL-LAB-{index}", 6 if index % 2 else 0)
    count_bag(context, "PORTAL-EXCLUDED", 99, is_lagged=True)
    authenticate(api_client, context, monkeypatch)
    private = api_client.get("/api/v1/dashboards/entomology/", {"week": "2026-W06"}).json()

    public = portal.indicators(context.actor.organization, K10, ["egg_positivity"])

    assert public["values"]["egg_positivity"] == 50
    assert public["suppressed"]["egg_positivity"] is False
    assert round(100 * private["totals"]["positive"] / private["totals"]["counted"], 1) == 50
    extra = count_bag(context, "PORTAL-VOID-COUNT", 20)
    count = EggCountAttempt.objects.get(bag=extra)
    outcome = command(
        context,
        "void_count",
        LabTarget("count", count.pk),
        {
            "expected_revision": 1,
            "reason_code": "other",
            "reason": "Synthetic corrected portal count",
        },
    )
    assert outcome.status == 200
    assert (
        portal.indicators(context.actor.organization, K10, ["egg_positivity"])["values"][
            "egg_positivity"
        ]
        == 50
    )
    # A positive count contrary to the field flag creates an open independent-QA request.
    count_bag(context, "PORTAL-OPEN-QA", 900, has_eggs=False)
    assert (
        portal.indicators(context.actor.organization, K10, ["egg_positivity"])["values"][
            "egg_positivity"
        ]
        == 50
    )


@pytest.mark.django_db
def test_scoped_portal_never_falls_back_to_organization_data(api_client, monkeypatch, org_b):
    context = lab_context(monkeypatch)
    capture_bag(context, "PORTAL-PRIVATE", new_source=True)
    foreign = portal.PortalScope(
        center_id=uuid4(), quadrant_id=context.field.point.block.quadrant_id
    )

    assert portal.coverage(context.actor.organization, K10, scope=foreign)["areas"] == []
    assert portal.indicators(context.actor.organization, K10, ["readings_total"], foreign)[
        "values"
    ] == {"readings_total": 0}
    assert portal.indicators(org_b, K10, ["readings_total"])["values"] == {"readings_total": 0}
    for organization in (context.actor.organization, org_b):
        configure_portal(organization, indicators=["readings_total"])
    first = api_client.get(f"/api/v1/portal/{context.actor.organization.slug}/").json()
    other = api_client.get(f"/api/v1/portal/{org_b.slug}/").json()
    assert first["indicators"]["values"]["readings_total"] is None
    assert other["indicators"]["values"]["readings_total"] == 0


@pytest.mark.django_db
def test_cross_route_totals_cannot_reconstruct_hidden_week_or_quadrant(
    api_client, org_a, monkeypatch
):
    center = make_center(org_a, "PORTAL-MATRIX")
    quadrants = [make_point(org_a, center, f"PORTAL-{code}")[0] for code in ("A", "B", "C")]
    for quadrant in quadrants:
        QuadrantVersion.objects.create(
            organization=org_a, quadrant=quadrant, revision=1, geometry=GEOMETRY, effective_from=AT
        )
    source_cells = []
    for week, area, contributors in ((0, 0, 9), (0, 1, 12), (1, 0, 14), (1, 1, 18), (2, 2, 20)):
        source_cells.append(
            {
                "period": (AT + timedelta(weeks=week)).date().isoformat(),
                "area_id": quadrants[area].pk,
                "area_code": quadrants[area].code,
                "center_id": center.pk,
                "contributors": contributors,
                "releases": contributors,
                "quantity": contributors * 2,
                "latest": AT,
            }
        )
    # A classified source fixture keeps this test at the aggregate/route layer; source SQL is covered above.
    monkeypatch.setattr(
        "privacy.portal._release_cells", lambda _organization, _window: source_cells
    )
    configure_portal(
        org_a,
        indicators=["releases_total", "quadrants_covered", "releases_by_week", "coverage"],
    )
    prefix = f"/api/v1/portal/{org_a.slug}/"

    home = api_client.get(prefix).json()["indicators"]
    weekly = api_client.get(prefix + "releases-by-week/").json()
    areas = api_client.get(prefix + "coverage/").json()["areas"]

    assert home["values"] == {"releases_total": None, "quadrants_covered": None}
    assert weekly["cutoff"] is None
    assert all(row["releases"] is row["quantity"] is None for row in weekly["rows"][:4])
    assert weekly["rows"][4]["releases"] == 20
    assert [area["releases"] for area in areas] == [None, None, 20]
    # Taking just one center/quadrant reuses the canonical complementary mask.
    narrowed = portal.releases_by_week(org_a, K10, portal.PortalScope(center.pk, quadrants[1].pk))
    assert all(row["suppressed"] is True for row in narrowed["rows"])
