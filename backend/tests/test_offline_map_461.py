"""#461: map manifest producer, extract versions (publish/void), versioned tiles and rule default."""

import hashlib
import importlib
from io import BytesIO
from pathlib import Path

import pytest
from django.apps import apps
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.exceptions import NotFound

from core.exceptions import FieldValidationError
from field_sync.cursor import decode_cursor
from field_sync.services import bootstrap_bundle, sync_batch
from geography.map_extracts import (
    BUNDLED_DIR,
    ExtractUpload,
    ExtractVoid,
    ensure_bundled_extract,
    publish_extract_version,
    read_pmtiles_header,
    void_extract_version,
)
from geography.models import MapExtract, MapExtractVersion, Quadrant, QuadrantVersion
from geography.services import QuadrantCreation, create_quadrant
from organizations.models import Center, all_scope
from rules.models import RuleParameterVersion
from rules.seeds import seed_default_rule_parameters
from rules.selectors import get_values_in_force
from tests.factories import MembershipFactory, OrganizationFactory, ProfileFactory
from tests.ovitrap_support import second_courier, setup_field

SEED = (BUNDLED_DIR / "merida.pmtiles").read_bytes()
SEED_SHA = hashlib.sha256(SEED).hexdigest()
KEY = "departure_requires_offline_map"


def square(west, south, side=0.01):
    ring = [[west, south], [west + side, south], [west + side, south + side], [west, south + side]]
    return {"type": "Polygon", "coordinates": [[*ring, ring[0]]]}


INSIDE = square(-89.63, 20.96)  # Mérida, inside the seed bounds
OUTSIDE = square(-100.0, 20.0)


@pytest.fixture(autouse=True)
def private_root(settings, tmp_path):
    settings.UPLOADS_PRIVATE_ROOT = tmp_path


def field_with_quadrant(geometry=INSIDE):
    field = setup_field()
    field.profile.permission_codes += ["field.bootstrap", "quadrant.publish", "quadrant.read"]
    field.profile.save(update_fields=["permission_codes"])
    field.quadrant = field.point.block.quadrant
    QuadrantVersion.objects.create(
        organization=field.batch.organization,
        quadrant=field.quadrant,
        revision=1,
        geometry=geometry,
        effective_from=timezone.now(),
    )
    ensure_bundled_extract(field.batch.organization)
    field.extract = MapExtract.objects.get(organization=field.batch.organization)
    return field


def manifest_changes(batch, cursor):
    position = decode_cursor(cursor, batch.organization.pk, batch.user.pk)
    return sync_batch(batch, [], position).changes.map_manifests


def v2_bytes():
    return SEED + b"#461-v2"  # same header and bounds, different hash


def publish(field, content):
    upload = ExtractUpload(
        field.batch.organization, field.extract.pk, BytesIO(content), field.membership.user
    )
    return publish_extract_version(upload)


def void(field, version):
    return void_extract_version(
        ExtractVoid(
            field.batch.organization,
            field.membership.user,
            field.extract.pk,
            version,
            "other",
            "Corrupt tiles in the north",
        )
    )


def test_pmtiles_header_of_the_seed_matches_the_documented_bounds():
    header = read_pmtiles_header(SEED[:127])
    assert (header.min_zoom, header.max_zoom) == (0, 15)
    assert [round(value, 2) for value in header.bounds] == [-89.74, 20.86, -89.52, 21.08]


@pytest.mark.django_db
def test_bootstrap_names_the_seed_extract_with_real_hash_and_is_ready():
    field = field_with_quadrant()
    bundle = bootstrap_bundle(field.batch)
    assert bundle["map_manifests"] == [
        {
            "asset_id": "merida.pmtiles",
            "version": "1",
            "sha256": SEED_SHA,
            "size_bytes": len(SEED),
            "quadrant_id": str(field.quadrant.pk),
            "licensed": True,
        }
    ]
    assert bundle["map_manifest_ready"] is True


@pytest.mark.django_db
def test_a_quadrant_outside_every_extract_gets_no_row_and_is_not_ready():
    field = field_with_quadrant(OUTSIDE)
    bundle = bootstrap_bundle(field.batch)
    assert bundle["map_manifests"] == []
    assert bundle["map_manifest_ready"] is False


@pytest.mark.django_db
def test_publish_appends_v2_for_bootstrap_and_sync_and_void_returns_v1():
    field = field_with_quadrant()
    cursor = bootstrap_bundle(field.batch)["cursor"]
    published = publish(field, v2_bytes())
    assert published.version == 2
    assert published.sha256 == hashlib.sha256(v2_bytes()).hexdigest()
    [change] = manifest_changes(field.batch, cursor)
    assert (change["resource_id"], change["data"]["version"]) == (str(field.quadrant.pk), "2")
    assert change["data"]["sha256"] == published.sha256
    assert bootstrap_bundle(field.batch)["map_manifests"][0]["version"] == "2"

    void(field, 2)
    changes = manifest_changes(field.batch, cursor)
    assert [row["data"]["version"] for row in changes] == ["2", "1"]
    # A void moves the number back; the change version must still differ (phones keep the newest).
    assert changes[0]["resource_version"] != changes[1]["resource_version"]
    assert bootstrap_bundle(field.batch)["map_manifests"][0]["sha256"] == SEED_SHA


@pytest.mark.django_db
def test_an_extract_of_organization_a_is_never_offered_to_organization_b():
    field_a = field_with_quadrant()
    field_b = field_with_quadrant()
    cursor_b = bootstrap_bundle(field_b.batch)["cursor"]
    publish(field_a, v2_bytes())
    assert manifest_changes(field_b.batch, cursor_b) == []
    assert bootstrap_bundle(field_b.batch)["map_manifests"][0]["version"] == "1"
    with pytest.raises(NotFound):
        publish_extract_version(
            ExtractUpload(field_b.batch.organization, field_a.extract.pk, BytesIO(v2_bytes()), None)
        )


@pytest.mark.django_db
def test_an_invalid_file_is_refused_and_leaves_nothing_behind(tmp_path):
    field = field_with_quadrant()
    with pytest.raises(FieldValidationError) as refused:
        publish(field, b"not a pmtiles archive" * 10)
    assert refused.value.fields == {"file": [{"code": "map_extract_invalid", "params": {}}]}
    assert MapExtractVersion.objects.filter(extract=field.extract).count() == 1
    assert not any(Path(tmp_path).rglob("*.pmtiles*"))


@pytest.mark.django_db
def test_a_new_quadrant_inside_the_extract_publishes_its_manifest():
    field = field_with_quadrant()
    owner = second_courier(field)
    cursor = bootstrap_bundle(owner)["cursor"]
    center = Center.objects.get(organization=field.batch.organization)
    quadrant, _ = create_quadrant(
        center, QuadrantCreation(field.membership, "Q-new", square(-89.61, 20.95))
    )
    [change] = manifest_changes(owner, cursor)
    assert change["resource_id"] == str(quadrant.pk)
    assert change["data"]["asset_id"] == "merida.pmtiles"


@pytest.mark.django_db
def test_versioned_tiles_serve_the_exact_manifest_bytes(client):
    field = field_with_quadrant()
    publish(field, v2_bytes())
    response = client.get("/api/v1/map-tiles/merida/2.pmtiles")
    body = b"".join(response.streaming_content)
    assert response.status_code == 200
    assert hashlib.sha256(body).hexdigest() == hashlib.sha256(v2_bytes()).hexdigest()
    assert response["Cache-Control"] == "public, max-age=31536000, immutable"
    assert response["ETag"] == f'"{hashlib.sha256(v2_bytes()).hexdigest()}"'
    seed = client.get(f"/api/v1/map-tiles/merida/1.pmtiles?sha256={SEED_SHA}")
    assert hashlib.sha256(b"".join(seed.streaming_content)).hexdigest() == SEED_SHA
    for missing in ("unknown/1", "merida/9"):
        assert client.get(f"/api/v1/map-tiles/{missing}.pmtiles").status_code == 404
    assert client.get(f"/api/v1/map-tiles/merida/2.pmtiles?sha256={SEED_SHA}").status_code == 404
    void(field, 2)
    assert client.get("/api/v1/map-tiles/merida/2.pmtiles").status_code == 404
    assert client.get("/api/v1/map-tiles/merida.pmtiles").status_code == 200  # legacy builds


@pytest.mark.django_db
def test_admin_api_lists_publishes_and_voids_with_map_extract_manage(api_client):
    field = field_with_quadrant()
    admin = MembershipFactory(organization=field.batch.organization, scope=all_scope())
    viewer = MembershipFactory(organization=field.batch.organization, scope=all_scope())
    admin.profiles.add(
        ProfileFactory(
            organization=field.batch.organization,
            scope=all_scope(),
            permission_codes=["map_extract.manage"],
        )
    )
    api_client.force_authenticate(viewer.user)
    assert api_client.get("/api/v1/map-extracts/").status_code == 403
    api_client.force_authenticate(admin.user)
    listed = api_client.get("/api/v1/map-extracts/").json()["results"]
    assert [(row["code"], [v["version"] for v in row["versions"]]) for row in listed] == [
        ("merida", [1])
    ]
    url = f"/api/v1/map-extracts/{field.extract.pk}/versions/"
    upload = SimpleUploadedFile("north.pmtiles", v2_bytes())
    created = api_client.post(url, {"file": upload}, format="multipart")
    assert created.status_code == 201
    assert created.json()["version"] == 2
    voided = api_client.post(
        f"{url}2/void/", {"reason_code": "other", "reason": "Wrong region"}, format="json"
    )
    assert voided.status_code == 200
    assert voided.json()["void_reason_code"] == "other"
    again = api_client.post(
        f"{url}2/void/", {"reason_code": "other", "reason": "Wrong region"}, format="json"
    )
    assert again.status_code == 400
    foreign = OrganizationFactory()
    ensure_bundled_extract(foreign)
    other = MapExtract.objects.get(organization=foreign)
    foreign_void = f"/api/v1/map-extracts/{other.pk}/versions/1/void/"
    body = {"reason_code": "other", "reason": "Wrong region"}
    assert api_client.post(foreign_void, body, format="json").status_code == 404


def migration(app, name):
    return importlib.import_module(f"{app}.migrations.{name}")


@pytest.mark.django_db
def test_new_organizations_require_the_map_and_existing_ones_get_a_version_1():
    fresh = OrganizationFactory()
    seed_default_rule_parameters(fresh)
    assert get_values_in_force(fresh, timezone.now())[KEY] == 1

    existing = OrganizationFactory()
    seed_default_rule_parameters(existing)
    first = RuleParameterVersion.objects.get(organization=existing, parameter__key=KEY)
    old = RuleParameterVersion.objects.create(
        organization=existing,
        parameter=first.parameter,
        value=0,
        effective_from=timezone.now(),
        effective_date=first.effective_date,
        reason="seed: design brief",
    )
    assert get_values_in_force(existing, timezone.now())[KEY] == 0
    run = migration("rules", "0006_departure_requires_offline_map").require_offline_map
    run(apps, None)
    run(apps, None)  # idempotent: the value in force is already 1
    added = RuleParameterVersion.objects.filter(organization=existing, parameter__key=KEY)
    assert added.count() == 3
    latest = added.exclude(pk__in=[first.pk, old.pk]).get()
    assert (latest.value, latest.created_by_id) == (1, None)
    assert latest.reason.startswith("migration:")
    assert get_values_in_force(existing, timezone.now())[KEY] == 1
    assert RuleParameterVersion.objects.filter(organization=fresh, parameter__key=KEY).count() == 1


@pytest.mark.django_db
def test_seed_migration_registers_the_committed_file_for_existing_organizations():
    organization = OrganizationFactory()
    migration("geography", "0010_register_bundled_extract").register_bundled_extract(apps, None)
    version = MapExtractVersion.objects.get(organization=organization)
    assert (version.extract.code, version.version, version.sha256) == ("merida", 1, SEED_SHA)
    assert version.size_bytes == len(SEED)
    assert [round(value, 2) for value in version.bounds] == [-89.74, 20.86, -89.52, 21.08]
    assert Quadrant.objects.filter(organization=organization).count() == 0
