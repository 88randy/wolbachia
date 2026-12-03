"""#119: larval EA-1 surveys, protocol-versioned indices, module gate, bands and isolation."""

from datetime import UTC, date, datetime, timedelta

import pytest
from django.db import DatabaseError, connection, transaction

from core.exceptions import ImmutableRecordError
from geography.models import Quadrant
from lab.larval.models import LarvalSurvey, LarvalSurveyVoid
from lab.larval.permissions import ADMIN_CODES
from lab.larval.protocols import PROTOCOL_CODE, evaluate
from organizations.models import Center, all_scope
from rules.models import BandVersion
from tests.factories import UserFactory
from tests.query_budget import assert_constant_queries
from tests.test_core_b_27 import member_with

pytestmark = pytest.mark.django_db

SURVEYS = "/api/v1/larval-surveys/"
MODULE = "/api/v1/larval-module/"
PROTOCOLS = "/api/v1/larval-protocols/"
DAY = "2026-01-26"
ALL_METRICS = ["ipp", "icpp", "icp", "irp", "breteau"]
# Reviewed worked example: 40 houses, 6 positive; 55 containers, 11 positive; 17 pupae in 5 houses.
EXAMPLE = {
    "surveyed_on": DAY,
    "species": "aedes_aegypti",
    "houses_inspected": 40,
    "houses_positive": 6,
    "containers_inspected": 55,
    "containers_positive": 11,
    "total_pupae": 17,
    "houses_positive_pupae": 5,
}


def make_quadrant(organization, code):
    center = Center.objects.create(organization=organization, code=f"C-{code}", name=code)
    quadrant = Quadrant.objects.create(organization=organization, code=f"Q-{code}", center=center)
    return center, quadrant


@pytest.fixture
def setup(api_client, org_a, make_member):
    user = member_with(make_member, org_a, ADMIN_CODES)
    api_client.force_authenticate(user)
    center, quadrant = make_quadrant(org_a, "a")
    return api_client, org_a, center, quadrant


def enable(client, metrics=None):
    body = {"enabled": True, **({} if metrics is None else {"adopted_metrics": metrics})}
    response = client.post(MODULE, body, format="json")
    assert response.status_code == 201, response.content
    return response.json()


def create(client, quadrant, **values):
    return client.post(SURVEYS, {"quadrant": str(quadrant.pk), **EXAMPLE, **values}, format="json")


def by_metric(survey):
    return {row["metric"]: row for row in survey["calculations"]}


# --- Worked examples and zero denominators -------------------------------------------------


def test_worked_example_exact_values_units_and_names(setup):
    client, _, _, quadrant = setup
    enable(client, ALL_METRICS)

    response = create(client, quadrant)

    assert response.status_code == 201, response.content
    rows = by_metric(response.json())
    # IPP = 100 * total pupae / inspected houses = 100 * 17 / 40 = 42.5
    # ICPP = 100 * houses positive for pupae / inspected houses = 100 * 5 / 40 = 12.5
    # ICP = 100 * positive houses / inspected houses = 100 * 6 / 40 = 15.0
    # IRP = 100 * positive containers / inspected containers = 100 * 11 / 55 = 20.0
    # Breteau = 100 * positive containers / inspected houses = 100 * 11 / 40 = 27.5
    expected = {
        "ipp": (17, 40, 42.5, "pupae_per_100_houses"),
        "icpp": (5, 40, 12.5, "percent"),
        "icp": (6, 40, 15.0, "percent"),
        "irp": (11, 55, 20.0, "percent"),
        "breteau": (11, 40, 27.5, "containers_per_100_houses"),
    }
    assert {
        name: (r["numerator"], r["denominator"], r["value"], r["unit"]) for name, r in rows.items()
    } == expected
    assert {r["protocol"] for r in rows.values()} == {PROTOCOL_CODE}
    assert response.json()["code"] == "LS-00001"


def test_rounding_is_half_up_once():
    # 100 * 1 / 16 = 6.25 -> 6.3 (half up; binary floats would give 6.2); 100 * 1 / 3 = 33.33 -> 33.3
    assert str(evaluate(1, 16)) == "6.3"
    assert str(evaluate(1, 3)) == "33.3"
    assert str(evaluate(0, 7)) == "0.0"


def test_zero_denominators_are_null_with_reason_and_never_zero(setup):
    client, _, _, quadrant = setup
    enable(client, ALL_METRICS)

    empty = create(
        client,
        quadrant,
        houses_inspected=0,
        houses_positive=0,
        containers_inspected=0,
        containers_positive=0,
        total_pupae=0,
        houses_positive_pupae=0,
    )
    no_containers = create(client, quadrant, containers_inspected=0, containers_positive=0)

    assert {(r["value"], r["reason"]) for r in empty.json()["calculations"]} == {
        (None, "zero_denominator")
    }
    rows = by_metric(no_containers.json())
    assert (rows["irp"]["value"], rows["irp"]["reason"]) == (None, "zero_denominator")
    # Breteau divides by houses, so it keeps its own value; 100 * 0 / 40 for the others is a real 0.
    assert rows["breteau"]["value"] == 0.0
    assert rows["ipp"]["value"] == 42.5


# --- Module gate ---------------------------------------------------------------------------


def test_module_is_disabled_by_default_and_refuses_writes_with_409(setup):
    client, *_, quadrant = setup

    state = client.get(MODULE).json()
    response = create(client, quadrant)

    assert (state["enabled"], state["adopted_metrics"]) == (False, ["ipp", "icpp"])
    assert response.status_code == 409
    assert response.json()["code"] == "module_disabled"
    assert response.json()["blocked_by"][0]["reason"] == "module_disabled"
    assert LarvalSurvey.objects.count() == 0
    assert client.get(SURVEYS).json()["results"] == []


def test_enabled_capture_then_disable_keeps_history_readable(setup):
    client, _, _, quadrant = setup
    enable(client)
    survey_id = create(client, quadrant).json()["id"]

    disabled = client.post(MODULE, {"enabled": False}, format="json")
    refused = create(client, quadrant)

    assert disabled.json()["enabled"] is False
    assert refused.status_code == 409
    listed = client.get(SURVEYS).json()["results"]
    assert [row["id"] for row in listed] == [survey_id]
    assert client.get(f"{SURVEYS}{survey_id}/").status_code == 200
    assert LarvalSurvey.objects.count() == 1
    # Re-enabling is its own appended fact; nothing was rewritten.
    enable(client)
    assert create(client, quadrant).status_code == 201


def test_default_adoption_calculates_only_verified_op08_metrics(setup):
    client, _, _, quadrant = setup
    enable(client)

    rows = by_metric(create(client, quadrant).json())

    assert (rows["ipp"]["value"], rows["icpp"]["value"]) == (42.5, 12.5)
    for name in ("icp", "irp", "breteau"):
        assert (rows[name]["value"], rows[name]["reason"]) == (None, "protocol_not_verified")
        assert rows[name]["numerator"] is not None


def test_protocols_list_names_versions_and_adoption(setup):
    client, *_ = setup

    protocol = client.get(PROTOCOLS).json()[0]

    assert protocol["code"] == PROTOCOL_CODE
    metrics = {m["code"]: m for m in protocol["metrics"]}
    assert metrics["ipp"]["aliases"] == ["pupae_index"]
    assert (metrics["ipp"]["adopted"], metrics["icp"]["adopted"]) == (True, False)
    assert (metrics["ipp"]["banded"], metrics["breteau"]["banded"]) == (False, True)


def test_module_enable_needs_its_own_grant_and_known_metrics(api_client, org_a, make_member):
    reader = member_with(make_member, org_a, ("larval_survey.read", "larval_survey.create"))
    api_client.force_authenticate(reader)
    assert api_client.post(MODULE, {"enabled": True}, format="json").status_code == 403

    admin = member_with(make_member, org_a, ADMIN_CODES)
    api_client.force_authenticate(admin)
    response = api_client.post(
        MODULE, {"enabled": True, "adopted_metrics": ["ipp", "invented"]}, format="json"
    )
    assert response.status_code == 400
    assert response.json()["fields"]["adopted_metrics"][0]["code"] == "unknown_metric"


# --- Validation ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("override", "field", "code"),
    [
        ({"houses_positive": 41}, "houses_positive", "exceeds_inspected"),
        ({"containers_positive": 56}, "containers_positive", "exceeds_inspected"),
        (
            {"houses_positive_pupae": 41, "total_pupae": 90},
            "houses_positive_pupae",
            "exceeds_inspected",
        ),
        ({"total_pupae": 4}, "total_pupae", "below_houses_positive_pupae"),
        ({"species": "culex_quinquefasciatus"}, "species", "species_protocol_mismatch"),
        ({"protocol": "made-up-v9"}, "protocol", "unknown_protocol"),
        ({"surveyed_on": "2999-01-01"}, "surveyed_on", "future_date"),
        ({"egg_count": 12}, "egg_count", "source_mixing_not_allowed"),
        (
            {"reading": "00000000-0000-0000-0000-000000000000"},
            "reading",
            "source_mixing_not_allowed",
        ),
        ({"houses_inspected": -1}, "houses_inspected", "min_value"),
    ],
)
def test_impossible_counts_and_source_mixing_are_refused_with_codes(setup, override, field, code):
    client, _, _, quadrant = setup
    enable(client)

    response = create(client, quadrant, **override)

    assert response.status_code == 400
    assert response.json()["code"] == "validation_error"
    assert response.json()["fields"][field][0]["code"] == code
    assert LarvalSurvey.objects.count() == 0


def test_database_refuses_impossible_counts_and_cross_center_rows(setup):
    client, org, center, quadrant = setup
    enable(client)
    other_center, _ = make_quadrant(org, "b")
    base = {
        "organization": org,
        "created_by": UserFactory(),
        "surveyed_on": date(2026, 1, 26),
        "species": "aedes_aegypti",
        "protocol": PROTOCOL_CODE,
        "houses_inspected": 1,
        "houses_positive": 0,
        "containers_inspected": 1,
        "containers_positive": 0,
        "total_pupae": 0,
        "houses_positive_pupae": 0,
    }
    with pytest.raises(DatabaseError), transaction.atomic():
        LarvalSurvey.objects.create(
            code="X-1", center=center, quadrant=quadrant, **{**base, "houses_positive": 2}
        )
    with pytest.raises(DatabaseError), transaction.atomic():
        LarvalSurvey.objects.create(code="X-2", center=other_center, quadrant=quadrant, **base)


# --- Bands (#411): none configured stays neutral -------------------------------------------


def band_version(org, metric, effective_from, bounds, revision=1):
    return BandVersion.objects.create(
        organization=org,
        metric=metric,
        revision=revision,
        protocol="Synthetic band protocol",
        bounds=bounds,
        effective_from=effective_from,
        effective_date=effective_from.date(),
    )


THREE = [
    {"code": "low", "lower": 0, "upper": 10},
    {"code": "moderate", "lower": 10, "upper": 20},
    {"code": "high", "lower": 20, "upper": None},
]


def test_without_configured_bands_every_value_is_neutral(setup):
    client, _, _, quadrant = setup
    enable(client, ALL_METRICS)

    rows = by_metric(create(client, quadrant).json())

    assert {r["band"]["status"] for r in rows.values()} == {"unconfigured"}
    assert {r["band"]["code"] for r in rows.values()} == {None}


def test_bands_classify_with_the_policy_in_force_at_the_survey_day(setup):
    client, org, _, quadrant = setup
    enable(client, ALL_METRICS)
    first = datetime(2026, 1, 1, tzinfo=UTC)
    band_version(org, "icp", first, THREE)
    band_version(org, "irp", first, THREE)
    # Effective after the survey day: it must not reclassify the earlier survey.
    band_version(org, "breteau", datetime(2026, 2, 1, tzinfo=UTC), THREE)

    rows = by_metric(create(client, quadrant).json())

    # ICP 15.0 is moderate [10, 20); IRP 20.0 is high [20, inf): the lower bound is inclusive.
    assert (rows["icp"]["band"]["status"], rows["icp"]["band"]["code"]) == (
        "classified",
        "moderate",
    )
    assert rows["irp"]["band"]["code"] == "high"
    assert rows["irp"]["band"]["protocol"] == "Synthetic band protocol"
    assert rows["breteau"]["band"]["status"] == "unconfigured"
    # IPP and ICPP have no band store, and a missing value is not applicable.
    assert rows["ipp"]["band"]["status"] == "unconfigured"


def test_a_withdrawn_band_set_is_neutral_again(setup):
    client, org, _, quadrant = setup
    enable(client, ALL_METRICS)
    band_version(org, "icp", datetime(2026, 1, 1, tzinfo=UTC), THREE)
    band_version(org, "icp", datetime(2026, 1, 10, tzinfo=UTC), [], revision=2)

    rows = by_metric(create(client, quadrant).json())

    assert rows["icp"]["band"]["status"] == "unconfigured"


def test_zero_denominator_value_is_not_applicable_for_bands(setup):
    client, org, _, quadrant = setup
    enable(client, ALL_METRICS)
    band_version(org, "irp", datetime(2026, 1, 1, tzinfo=UTC), THREE)

    rows = by_metric(create(client, quadrant, containers_inspected=0, containers_positive=0).json())

    assert rows["irp"]["band"]["status"] == "not_applicable"


# --- Isolation, scope and default deny -----------------------------------------------------


def test_default_deny_without_codes_and_with_empty_scope(api_client, org_a, make_member):
    _, quadrant = make_quadrant(org_a, "a")
    nobody = member_with(make_member, org_a, ())
    api_client.force_authenticate(nobody)
    assert api_client.get(SURVEYS).status_code == 403
    assert create(api_client, quadrant).status_code == 403

    none_scope = {
        "centers": {"mode": "none", "ids": []},
        "quadrants": {"mode": "none", "ids": []},
    }
    sealed = member_with(make_member, org_a, ADMIN_CODES, none_scope)
    api_client.force_authenticate(sealed)
    assert api_client.get(SURVEYS).json()["results"] == []
    assert create(api_client, quadrant).status_code == 404


def test_foreign_organization_center_and_quadrant_isolation(api_client, org_a, org_b, make_member):
    admin = member_with(make_member, org_a, ADMIN_CODES)
    api_client.force_authenticate(admin)
    center_one, quadrant_one = make_quadrant(org_a, "one")
    _, quadrant_two = make_quadrant(org_a, "two")
    enable(api_client)
    visible = create(api_client, quadrant_one).json()
    hidden = create(api_client, quadrant_two).json()
    _, foreign_quadrant = make_quadrant(org_b, "foreign")
    scoped = {
        "centers": {"mode": "selected", "ids": [str(center_one.pk)]},
        "quadrants": {"mode": "selected", "ids": [str(quadrant_one.pk)]},
    }
    limited = member_with(make_member, org_a, ADMIN_CODES, scoped)
    other_org = member_with(make_member, org_b, ADMIN_CODES, all_scope())

    api_client.force_authenticate(limited)
    assert [r["id"] for r in api_client.get(SURVEYS).json()["results"]] == [visible["id"]]
    assert api_client.get(f"{SURVEYS}{hidden['id']}/").status_code == 404
    assert create(api_client, quadrant_two).status_code == 404
    assert create(api_client, quadrant_one).status_code == 201

    api_client.force_authenticate(other_org)
    assert api_client.get(SURVEYS).json()["results"] == []
    assert api_client.get(f"{SURVEYS}{visible['id']}/").status_code == 404
    # A foreign quadrant is indistinguishable from an unknown one.
    assert create(api_client, quadrant_one).status_code == 404
    assert api_client.get(f"{MODULE}").json()["enabled"] is False
    assert foreign_quadrant.organization_id == org_b.pk


def test_code_lookup_and_filters(setup):
    client, _, _, quadrant = setup
    enable(client)
    create(client, quadrant)
    create(client, quadrant, surveyed_on="2026-02-02", species="aedes_albopictus")

    assert [r["code"] for r in client.get(SURVEYS, {"code": "LS-00002"}).json()["results"]] == [
        "LS-00002"
    ]
    dated = client.get(SURVEYS, {"date_from": "2026-02-01"}).json()["results"]
    assert [r["species"] for r in dated] == ["aedes_albopictus"]
    assert (
        client.get(SURVEYS, {"ordering": "surveyed_on"}).json()["results"][0]["code"] == "LS-00001"
    )


# --- Void ----------------------------------------------------------------------------------


def test_void_is_an_appended_fact_hidden_by_default(setup):
    client, _, _, quadrant = setup
    enable(client)
    survey = create(client, quadrant).json()
    url = f"{SURVEYS}{survey['id']}/void/"

    short = client.post(url, {"reason": "too short"}, format="json")
    done = client.post(url, {"reason": "Entered against the wrong quadrant."}, format="json")
    again = client.post(url, {"reason": "Entered against the wrong quadrant."}, format="json")

    assert short.status_code == 400
    assert short.json()["fields"]["reason"][0]["code"] == "void_reason_too_short"
    assert done.status_code == 204
    assert (again.status_code, again.json()["code"]) == (409, "already_voided")
    assert client.get(SURVEYS).json()["results"] == []
    shown = client.get(SURVEYS, {"include_voided": "true"}).json()["results"]
    assert (shown[0]["is_voided"], shown[0]["void_reason"]) == (
        True,
        "Entered against the wrong quadrant.",
    )
    # The original counts are untouched.
    assert LarvalSurvey.objects.get(pk=survey["id"]).houses_inspected == 40


def test_void_while_disabled_returns_409(setup):
    client, _, _, quadrant = setup
    enable(client)
    survey = create(client, quadrant).json()
    client.post(MODULE, {"enabled": False}, format="json")

    response = client.post(
        f"{SURVEYS}{survey['id']}/void/",
        {"reason": "Entered against the wrong quadrant."},
        format="json",
    )

    assert (response.status_code, response.json()["code"]) == (409, "module_disabled")
    assert LarvalSurveyVoid.objects.count() == 0


def test_stored_rows_are_insert_only(setup):
    client, *_, quadrant = setup
    enable(client)
    survey = LarvalSurvey.objects.get(pk=create(client, quadrant).json()["id"])

    survey.houses_inspected = 99
    with pytest.raises(ImmutableRecordError):
        survey.save()
    with connection.cursor() as cursor, pytest.raises(DatabaseError), transaction.atomic():
        cursor.execute("UPDATE lab_larvalsurvey SET total_pupae = 99")
    with connection.cursor() as cursor, pytest.raises(DatabaseError), transaction.atomic():
        cursor.execute("DELETE FROM lab_larvalmodulesetting")


# --- Query budget --------------------------------------------------------------------------


def test_list_query_count_does_not_grow_with_rows(setup):
    client, org, _, quadrant = setup
    enable(client, ALL_METRICS)
    band_version(org, "icp", datetime(2026, 1, 1, tzinfo=UTC), THREE)
    day = date(2026, 1, 1)

    def add(count):
        for index in range(count):
            created = create(
                client, quadrant, surveyed_on=(day + timedelta(days=index)).isoformat()
            )
            assert created.status_code == 201

    assert_constant_queries(client, f"{SURVEYS}?page_size=50", add)
