"""#462 S1: map extracts per center, insert-only map views, `/me/` and bootstrap `map_view`."""

import struct
from dataclasses import replace
from io import BytesIO

import pytest
from django.db import DatabaseError, IntegrityError, connection, transaction
from rest_framework.exceptions import NotFound

from core.exceptions import FieldValidationError, ImmutableRecordError
from field_sync.services import bootstrap_bundle
from geography.map_extracts import (
    ExtractLabel,
    ExtractUpload,
    publish_extract_version,
    register_extract,
    uncovered_quadrants,
)
from geography.map_views import MapViewInput, record_map_view, resolve_map_view, zoom_for
from geography.models import MapExtract, MapViewVersion
from geography.services import QuadrantCreation, create_quadrant
from organizations.models import Center, all_scope
from tests.factories import (
    DeviceFactory,
    MembershipFactory,
    OrganizationFactory,
    ProfileFactory,
)
from tests.test_offline_map_461 import INSIDE, SEED, field_with_quadrant, square

NORTH = [-89.70, 20.90, -89.55, 21.05]  # inside the seed, around INSIDE
VALLEY = [-100.5, 19.5, -99.5, 20.5]  # far from the seed


@pytest.fixture(autouse=True)
def private_root(settings, tmp_path):
    settings.UPLOADS_PRIVATE_ROOT = tmp_path


def pmtiles(bounds):
    """The seed header with other bounds: the producer only reads the header."""
    head = bytearray(SEED[:127])
    struct.pack_into("<4i", head, 102, *(round(edge * 10_000_000) for edge in bounds))
    return bytes(head) + b"tiles"


def publish(organization, code, bounds, center_code=""):
    extract = register_extract(
        organization, ExtractLabel(code, licence="ODbL", center_code=center_code)
    )
    upload = ExtractUpload(organization, extract.pk, BytesIO(pmtiles(bounds)), None)
    return publish_extract_version(upload)


def scoped_courier(field, center):
    """A courier whose scope is limited to one center."""
    scope = {
        "centers": {"mode": "selected", "ids": [str(center.pk)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    organization = field.batch.organization
    membership = MembershipFactory(organization=organization, scope=scope)
    membership.profiles.add(field.profile)
    return replace(
        field.batch, user=membership.user, device=DeviceFactory(organization=organization)
    )


def two_centers():
    field = field_with_quadrant()
    organization = field.batch.organization
    center_a = field.quadrant.center
    center_b = Center.objects.create(organization=organization, code="VAL", name="Valley")
    quadrant_b, _ = create_quadrant(
        center_b, QuadrantCreation(field.membership, "Q-VAL-1", square(-100.0, 20.0))
    )
    return field, center_a, center_b, quadrant_b


def manifests_by_quadrant(batch):
    return {row["quadrant_id"]: row["asset_id"] for row in bootstrap_bundle(batch)["map_manifests"]}


@pytest.mark.django_db
def test_each_quadrant_gets_the_extract_assigned_to_its_center():
    field, center_a, center_b, quadrant_b = two_centers()
    organization = field.batch.organization
    publish(organization, "north", NORTH, center_a.code)
    publish(organization, "valley", VALLEY, center_b.code)
    assert manifests_by_quadrant(field.batch) == {
        str(field.quadrant.pk): "north.pmtiles",
        str(quadrant_b.pk): "valley.pmtiles",
    }
    assert uncovered_quadrants(organization, None) == []


@pytest.mark.django_db
def test_a_center_without_its_own_extract_falls_back_to_the_organization_wide_one():
    field, center_a, center_b, quadrant_b = two_centers()
    organization = field.batch.organization
    # Valley extract belongs to center A, so it never serves center B's quadrant.
    publish(organization, "valley", VALLEY, center_a.code)
    rows = manifests_by_quadrant(field.batch)
    assert str(quadrant_b.pk) not in rows
    # Center A's own extract does not contain its quadrant: no row, even though the seed would.
    assert str(field.quadrant.pk) not in rows
    assert bootstrap_bundle(field.batch)["map_manifest_ready"] is False
    uncovered = {quadrant.code for quadrant in uncovered_quadrants(organization, None)}
    assert uncovered == {field.quadrant.code, "Q-VAL-1"}
    assert [q.code for q in uncovered_quadrants(organization, center_b.pk)] == ["Q-VAL-1"]


@pytest.mark.django_db
def test_admin_lists_uncovered_quadrants_per_center_and_only_its_own_organization(api_client):
    field, center_a, center_b, quadrant_b = two_centers()
    organization = field.batch.organization
    admin = MembershipFactory(organization=organization, scope=all_scope())
    admin.profiles.add(
        ProfileFactory(
            organization=organization, scope=all_scope(), permission_codes=["map_extract.manage"]
        )
    )
    api_client.force_authenticate(admin.user)
    url = "/api/v1/map-extracts/uncovered-quadrants/"
    body = api_client.get(url).json()
    assert [row["code"] for row in body["results"]] == ["Q-VAL-1"]
    assert body["results"][0]["center"] == str(center_b.pk)
    assert api_client.get(url, {"center": str(center_a.pk)}).json()["results"] == []
    foreign = field_with_quadrant(square(-100.0, 20.0))
    assert api_client.get(url, {"center": str(foreign.quadrant.center_id)}).json()["count"] == 0


@pytest.mark.django_db
def test_extract_center_is_fixed_and_must_be_of_the_same_organization():
    field, center_a, center_b, _ = two_centers()
    organization = field.batch.organization
    register_extract(organization, ExtractLabel("north", center_code=center_a.code))
    with pytest.raises(FieldValidationError):
        register_extract(organization, ExtractLabel("north", center_code=center_b.code))
    other = OrganizationFactory()
    with pytest.raises(FieldValidationError):
        register_extract(other, ExtractLabel("north", center_code=center_a.code))
    foreign_center = Center.objects.create(organization=other, code="X", name="X")
    with transaction.atomic():
        sid = transaction.savepoint()
        MapExtract.objects.create(
            organization=organization, code="bad", name="bad", center=foreign_center
        )
        with pytest.raises(IntegrityError), connection.cursor() as cursor:
            cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")
        transaction.savepoint_rollback(sid)


@pytest.mark.django_db
def test_map_view_fallback_chain_center_organization_quadrants_extract():
    field, center_a, center_b, _ = two_centers()
    organization = field.batch.organization
    author = field.membership.user
    # No views: the quadrants of the center decide (Valley's quadrant square).
    derived = resolve_map_view(organization, center_b.pk)
    assert derived["source"] == "quadrants"
    assert derived["bounds"] == [-100.0, 20.0, -99.99, 20.01]
    # An organization view wins over derived bounds, for every center.
    record_map_view(MapViewInput(organization, author, None, -90.0, 21.0, 11))
    assert resolve_map_view(organization, center_b.pk)["source"] == "organization"
    # A center view wins for that center only.
    record_map_view(MapViewInput(organization, author, center_b.pk, -100.0, 20.0, 13))
    assert resolve_map_view(organization, center_b.pk)["zoom"] == 13
    assert resolve_map_view(organization, center_a.pk)["zoom"] == 11
    # The newest row is current (insert-only history).
    record_map_view(MapViewInput(organization, author, None, -91.0, 21.0, 9))
    assert resolve_map_view(organization, None)["longitude"] == -91.0
    assert MapViewVersion.objects.filter(organization=organization).count() == 3
    # An organization without quadrants or views falls back to its extract bounds.
    empty = OrganizationFactory()
    publish(empty, "valley", VALLEY)
    assert resolve_map_view(empty, None)["source"] == "extract"
    assert resolve_map_view(OrganizationFactory(), None) is None


@pytest.mark.django_db
def test_map_views_are_insert_only_and_isolated_by_organization():
    field, _center_a, center_b, _ = two_centers()
    organization = field.batch.organization
    row = record_map_view(MapViewInput(organization, field.membership.user, None, -90, 21, 11))
    with pytest.raises(ImmutableRecordError):
        MapViewVersion.objects.filter(pk=row.pk).update(zoom=3)
    table = MapViewVersion._meta.db_table
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(f"UPDATE {table} SET zoom = 3 WHERE id = %s", [row.pk])  # noqa: S608
    other = OrganizationFactory()
    with pytest.raises(NotFound):
        record_map_view(MapViewInput(other, field.membership.user, center_b.pk, -90, 21, 11))
    record_map_view(MapViewInput(other, field.membership.user, None, 10, 10, 5))
    assert resolve_map_view(organization, None)["longitude"] == -90


@pytest.mark.django_db
def test_bootstrap_and_me_carry_the_view_of_the_callers_center(api_client):
    field, center_a, center_b, _ = two_centers()
    organization = field.batch.organization
    author = field.membership.user
    record_map_view(MapViewInput(organization, author, None, -90.0, 21.0, 11))
    record_map_view(MapViewInput(organization, author, center_b.pk, -100.0, 20.0, 13))
    # All-centers scope: the organization's view.
    assert bootstrap_bundle(field.batch)["map_view"]["source"] == "organization"
    courier = scoped_courier(field, center_b)
    view = bootstrap_bundle(courier)["map_view"]
    assert (view["longitude"], view["zoom"], view["source"]) == (-100.0, 13, "center")
    api_client.force_authenticate(courier.user)
    me = api_client.get("/api/v1/me/").json()
    assert me["map_view"]["source"] == "center"
    assert me["map_view"]["zoom"] == 13
    assert bootstrap_bundle(scoped_courier(field, center_a))["map_view"]["zoom"] == 11


@pytest.mark.django_db
def test_map_views_api_needs_organization_update_and_scope(api_client):
    field, center_a, center_b, _ = two_centers()
    organization = field.batch.organization
    admin = MembershipFactory(organization=organization, scope=all_scope())
    admin.profiles.add(
        ProfileFactory(
            organization=organization, scope=all_scope(), permission_codes=["organization.update"]
        )
    )
    viewer = MembershipFactory(organization=organization, scope=all_scope())
    api_client.force_authenticate(viewer.user)
    assert api_client.get("/api/v1/map-views/").status_code == 403
    api_client.force_authenticate(admin.user)
    body = {"longitude": -90, "latitude": 21, "zoom": 11}
    assert api_client.post("/api/v1/map-views/", body, format="json").status_code == 201
    center_body = {**body, "center": str(center_b.pk), "zoom": 13, "bounds": VALLEY}
    assert api_client.post("/api/v1/map-views/", center_body, format="json").status_code == 201
    api_client.post("/api/v1/map-views/", {**body, "zoom": 9}, format="json")
    rows = api_client.get("/api/v1/map-views/").json()["results"]
    assert [(row["center"], row["zoom"]) for row in rows] == [(str(center_b.pk), 13), (None, 9)]
    bad = {**body, "latitude": 95}
    assert api_client.post("/api/v1/map-views/", bad, format="json").status_code == 400
    inverted = {**body, "bounds": [1, 1, 0, 0]}
    assert api_client.post("/api/v1/map-views/", inverted, format="json").status_code == 400
    foreign = Center.objects.create(organization=OrganizationFactory(), code="F", name="F")
    stranger = {**body, "center": str(foreign.pk)}
    assert api_client.post("/api/v1/map-views/", stranger, format="json").status_code == 404
    # A center-limited admin may set its center's view, not the organization's.
    limited_scope = {
        "centers": {"mode": "selected", "ids": [str(center_a.pk)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    limited = MembershipFactory(organization=organization, scope=limited_scope)
    limited.profiles.add(
        ProfileFactory(
            organization=organization, scope=all_scope(), permission_codes=["organization.update"]
        )
    )
    api_client.force_authenticate(limited.user)
    assert api_client.post("/api/v1/map-views/", body, format="json").status_code == 403
    own = {**body, "center": str(center_a.pk)}
    assert api_client.post("/api/v1/map-views/", own, format="json").status_code == 201
    other_center = {**body, "center": str(center_b.pk)}
    assert api_client.post("/api/v1/map-views/", other_center, format="json").status_code == 404


def test_zoom_for_bounds_fits_a_city_and_a_country():
    assert zoom_for([-89.74, 20.86, -89.52, 21.08]) == 11
    assert zoom_for([-118.4, 14.5, -86.7, 32.7]) == 4
    assert zoom_for([0, 0, 0, 0]) == 16


def test_inside_fixture_is_inside_north():
    west, south = INSIDE["coordinates"][0][0]
    assert NORTH[0] <= west <= NORTH[2]
    assert NORTH[1] <= south <= NORTH[3]
