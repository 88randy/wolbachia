"""#411: authorization, append-only bands and the policy at each W53 figure's time."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest
from django.db import DatabaseError, connection, connections, transaction
from django.db.migrations.executor import MigrationExecutor
from psycopg import sql

from core.exceptions import (
    FieldValidationError,
    ImmutableRecordError,
    PhysicalDeleteForbiddenError,
)
from organizations.defaults import DEFAULT_PROFILE_PERMISSIONS
from organizations.exceptions import AdministrationBusyError
from organizations.services import lock_organization_configuration
from rules.band_serializers import EntomologyBandVersionCreateSerializer
from rules.band_services import BandVersionSpec, create_band_version, validate_band_bounds
from rules.models import BandVersion
from tests.test_core_b_27 import member_with

URL = "/api/v1/entomology-band-versions/"
DASHBOARD_URL = "/api/v1/dashboards/entomology/"
READ = "entomology_band_version.read"
CREATE = "entomology_band_version.create"
DASHBOARD_READ = "analytics.entomology.read"
AT = datetime(2026, 1, 26, 18, tzinfo=UTC)


def _migrate_bands_with_watchdog():
    worker = connections["default"]
    try:
        with worker.cursor() as cursor:
            cursor.execute("SET statement_timeout = '3s'")
        MigrationExecutor(worker).migrate([("rules", "0005_bandversion")])
    except DatabaseError as error:
        return error.__cause__.sqlstate
    finally:
        worker.close()
    return None


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("parent", ["accounts_user", "organizations_organization"])
def test_band_migration_parent_locks_fail_fast_and_leave_no_partial_schema(parent, org_a):
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    executor.migrate([("rules", "0004_void_reason_code")])
    try:
        with transaction.atomic(), ThreadPoolExecutor(max_workers=1) as pool:
            with connection.cursor() as cursor:
                cursor.execute(
                    sql.SQL("LOCK TABLE {} IN ROW EXCLUSIVE MODE").format(sql.Identifier(parent))
                )
            sqlstate = pool.submit(_migrate_bands_with_watchdog).result(timeout=10)
        assert sqlstate == "55P03"
        assert "rules_bandversion" not in connection.introspection.table_names()
    finally:
        MigrationExecutor(connection).migrate(latest)
    version = stored_version(org_a)
    MigrationExecutor(connection).migrate(latest)
    assert BandVersion.objects.get(pk=version.pk).protocol == version.protocol


def bounds():
    return [
        {"code": "low", "lower": 0, "upper": 2},
        {"code": "moderate", "lower": 2, "upper": 5},
        {"code": "high", "lower": 5, "upper": None},
    ]


def payload(**values):
    return {
        "metric": "icp",
        "protocol": "Synthetic protocol 411",
        "effective_from": "2026-01-26",
        "bounds": bounds(),
        **values,
    }


def stored_version(organization, **values):
    return BandVersion.objects.create(
        **{
            "organization": organization,
            "metric": "icp",
            "revision": 1,
            "protocol": "Synthetic historical protocol 411",
            "effective_from": AT,
            "effective_date": AT.astimezone(ZoneInfo(organization.timezone)).date(),
            "bounds": bounds(),
            **values,
        }
    )


@pytest.fixture
def clock(monkeypatch):
    clock = SimpleNamespace(now=AT)
    monkeypatch.setattr("django.utils.timezone.now", lambda: clock.now)
    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: clock.now)
    return clock


@pytest.fixture
def band_admin(api_client, org_a, make_member, clock):
    user = member_with(make_member, org_a, (READ, CREATE, DASHBOARD_READ))
    api_client.force_authenticate(user)
    return SimpleNamespace(client=api_client, user=user, organization=org_a, clock=clock)


@pytest.mark.parametrize(
    "invalid_bounds",
    [
        [{"code": "low", "lower": 1, "upper": None}],
        [{"code": "low", "lower": 0, "upper": 2}],
        [
            {"code": "low", "lower": 0, "upper": 2},
            {"code": "high", "lower": 1, "upper": None},
        ],
        [
            {"code": "low", "lower": 0, "upper": 2},
            {"code": "high", "lower": 3, "upper": None},
        ],
        [
            {"code": "high", "lower": 2, "upper": None},
            {"code": "low", "lower": 0, "upper": 2},
        ],
        [
            {"code": "low", "lower": 0, "upper": None},
            {"code": "high", "lower": 2, "upper": None},
        ],
        [
            {"code": "low", "lower": 0, "upper": 2},
            {"code": "low", "lower": 2, "upper": None},
        ],
        [
            {"code": "low", "lower": 0, "upper": 0},
            {"code": "high", "lower": 0, "upper": None},
        ],
        [{"code": "low", "lower": 0, "upper": float("inf")}],
        [{"code": "low", "lower": float("nan"), "upper": None}],
        [*bounds(), {"code": "high", "lower": 5, "upper": None}],
    ],
    ids=[
        "missing-zero",
        "missing-infinity",
        "overlap",
        "gap",
        "unordered",
        "early-infinity",
        "duplicate-label",
        "empty-interval",
        "infinite-number",
        "nan-number",
        "more-than-three",
    ],
)
def test_bounds_must_partition_nonnegative_values_once(invalid_bounds):
    with pytest.raises(FieldValidationError) as failure:
        validate_band_bounds(invalid_bounds)

    assert failure.value.fields == {"bounds": [{"code": "invalid_band_bounds", "params": {}}]}


@pytest.mark.parametrize("metric", ["pupae", "ipp", "icpp"])
def test_unconfirmed_metrics_are_rejected_before_storage(metric):
    serializer = EntomologyBandVersionCreateSerializer(data=payload(metric=metric))

    assert not serializer.is_valid()
    assert serializer.errors["metric"][0].code == "invalid_choice"


@pytest.mark.parametrize(
    ("values", "field"),
    [
        ({"protocol": "  "}, "protocol"),
        ({"bounds": [{"code": "free-text", "lower": 0, "upper": None}]}, "bounds"),
        ({"bounds": [{"code": "low", "lower": -1, "upper": None}]}, "bounds"),
    ],
)
def test_band_payload_requires_named_protocol_and_bounded_label_contract(values, field):
    serializer = EntomologyBandVersionCreateSerializer(data=payload(**values))

    assert not serializer.is_valid()
    assert field in serializer.errors


def test_only_admin_defaults_grant_band_configuration_authority():
    for permission in (READ, CREATE):
        assert {
            slug for slug, codes in DEFAULT_PROFILE_PERMISSIONS.items() if permission in codes
        } == {"admin"}


@pytest.mark.django_db
@pytest.mark.parametrize(("method", "granted"), [("get", (CREATE,)), ("post", (READ,))])
def test_read_and_create_require_their_own_permission(
    api_client, org_a, make_member, method, granted
):
    user = member_with(make_member, org_a, granted)
    api_client.force_authenticate(user)

    response = getattr(api_client, method)(URL, payload(), format="json")

    assert response.status_code == 403
    assert not BandVersion.objects.exists()


@pytest.mark.django_db
def test_band_api_requires_authentication(api_client):
    assert api_client.get(URL).status_code == 401
    assert api_client.post(URL, payload(), format="json").status_code == 401


@pytest.mark.django_db
def test_band_creation_and_history_keep_the_authenticated_organization(band_admin, org_b):
    foreign = stored_version(org_b)
    response = band_admin.client.post(
        URL,
        payload(organization=str(org_b.pk), created_by=str(foreign.pk)),
        format="json",
    )

    assert response.status_code == 201, response.data
    own = BandVersion.objects.get(pk=response.data["id"])
    assert (own.organization_id, own.created_by_id) == (
        band_admin.organization.pk,
        band_admin.user.pk,
    )
    history = band_admin.client.get(URL).json()
    assert history["count"] == 1
    assert [row["id"] for row in history["results"]] == [str(own.pk)]
    assert band_admin.client.get(f"{URL}{foreign.pk}/").status_code == 404
    dashboard = band_admin.client.get(DASHBOARD_URL, {"week": "2026-W05"}).json()
    assert [row["id"] for row in dashboard["bands"]] == [str(own.pk)]


@pytest.mark.django_db
def test_api_reports_coded_overlap_without_storing_a_version(band_admin):
    overlapping = [
        {"code": "low", "lower": 0, "upper": 2},
        {"code": "high", "lower": 1, "upper": None},
    ]

    response = band_admin.client.post(URL, payload(bounds=overlapping), format="json")

    assert response.status_code == 400
    assert response.data["code"] == "validation_error"
    assert response.data["fields"] == {"bounds": [{"code": "invalid_band_bounds", "params": {}}]}
    assert not BandVersion.objects.exists()


@pytest.mark.django_db
def test_past_effective_date_cannot_change_historical_bands(band_admin):
    response = band_admin.client.post(URL, payload(effective_from="2026-01-25"), format="json")

    assert response.status_code == 400
    assert response.data["fields"]["effective_from"] == [
        {"code": "effective_from_in_past", "params": {}}
    ]
    assert not BandVersion.objects.exists()


@pytest.mark.django_db
def test_w53_resolves_each_week_and_future_correction_without_rewriting_history(band_admin):
    client, clock = band_admin.client, band_admin.clock
    original = client.post(URL, payload(), format="json")
    assert original.status_code == 201, original.data
    assert BandVersion.objects.get(pk=original.data["id"]).effective_from == AT
    first = client.post(URL, payload(effective_from="2026-02-02"), format="json")
    corrected = client.post(
        URL,
        payload(effective_from="2026-02-02", protocol="Synthetic correction 411"),
        format="json",
    )
    scheduled = client.post(URL, payload(effective_from="2026-02-09"), format="json")
    assert first.status_code == corrected.status_code == scheduled.status_code == 201
    assert first.data["created_at"] == corrected.data["created_at"]
    assert BandVersion.objects.get(pk=corrected.data["id"]).effective_from == datetime(
        2026, 2, 2, 6, tzinfo=UTC
    )
    clock.now = datetime(2026, 2, 4, 18, tzinfo=UTC)

    current = client.get(DASHBOARD_URL, {"week": "2026-W06"}).json()
    historical = client.get(DASHBOARD_URL, {"week": "2026-W05"}).json()
    future = client.get(DASHBOARD_URL, {"week": "2026-W07"}).json()

    assert [row["id"] for row in current["bands"]] == [corrected.data["id"]]
    assert [row["id"] for row in current["previous_bands"]] == [original.data["id"]]
    assert [row["id"] for row in historical["bands"]] == [original.data["id"]]
    assert future["bands"] == current["bands"]
    assert historical["previous_bands"] == []
    history = client.get(URL, {"metric": "icp", "page_size": 2}).json()
    assert history["count"] == 4
    assert len(history["results"]) == 2
    assert history["next"] is not None
    assert client.get(f"{URL}{first.data['id']}/").status_code == 200


@pytest.mark.django_db
def test_empty_configuration_and_withdrawal_are_neutral_without_fallback(band_admin):
    client, clock = band_admin.client, band_admin.clock
    empty = client.get(DASHBOARD_URL, {"week": "2026-W05"}).json()
    assert empty["bands"] == empty["previous_bands"] == []
    original = client.post(URL, payload(), format="json")
    assert original.status_code == 201, original.data
    withdrawal = client.post(URL, payload(bounds=[], effective_from="2026-02-02"), format="json")
    assert withdrawal.status_code == 201, withdrawal.data
    clock.now = datetime(2026, 2, 4, 18, tzinfo=UTC)

    current = client.get(DASHBOARD_URL, {"week": "2026-W06"}).json()

    assert current["bands"] == []
    assert [row["id"] for row in current["previous_bands"]] == [original.data["id"]]
    assert BandVersion.objects.get(pk=withdrawal.data["id"]).bounds == []


@pytest.mark.django_db
def test_band_versions_reject_orm_mutation_and_deletion(org_a):
    version = stored_version(org_a)
    version.protocol = "Synthetic forbidden rewrite"

    with pytest.raises(ImmutableRecordError):
        version.save()
    with pytest.raises(ImmutableRecordError):
        BandVersion.objects.filter(pk=version.pk).update(bounds=[])
    with pytest.raises(PhysicalDeleteForbiddenError):
        version.delete()
    with pytest.raises(PhysicalDeleteForbiddenError):
        BandVersion.objects.filter(pk=version.pk).delete()
    version.refresh_from_db()
    assert version.bounds == bounds()


@pytest.mark.django_db(transaction=True)
def test_concurrent_configuration_is_retryable_and_retry_keeps_both_revisions(
    org_a, make_member, clock
):
    user, _membership = make_member(org_a, (CREATE,))
    spec = BandVersionSpec("icp", "Synthetic concurrent protocol 411", bounds(), AT.date())

    def create_on_other_connection():
        try:
            return create_band_version(org_a, spec, user)
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=1) as executor:
        with lock_organization_configuration(org_a.pk):
            first = create_band_version(org_a, spec, user)
            rejected = executor.submit(create_on_other_connection)
            with pytest.raises(AdministrationBusyError):
                rejected.result(timeout=10)
        corrected = executor.submit(create_on_other_connection).result(timeout=10)

    assert (first.revision, corrected.revision) == (1, 2)
    assert BandVersion.objects.filter(organization=org_a, metric="icp").count() == 2


@pytest.mark.django_db
@pytest.mark.parametrize(
    "statement",
    [
        "UPDATE rules_bandversion SET bounds = '[]'::jsonb WHERE id = %s",
        "DELETE FROM rules_bandversion WHERE id = %s",
    ],
    ids=["update", "delete"],
)
def test_database_guards_reject_raw_band_history_rewrites(org_a, statement):
    version = stored_version(org_a)

    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(statement, [version.pk])

    version.refresh_from_db()
    assert version.bounds == bounds()
