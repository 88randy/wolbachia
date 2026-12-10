"""#462 S2: bulk quadrant import (stage GeoJSON, per-feature results, all-or-nothing apply)."""

import json
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection

from core.exceptions import FieldValidationError
from geography.imports import ExistingQuadrants, evaluate_features, read_feature_collection

URL = "/api/v1/quadrant-imports/"


def square(west, south, side=0.01):
    ring = [[west, south], [west + side, south], [west + side, south + side], [west, south + side]]
    return {"type": "Polygon", "coordinates": [[*ring, ring[0]]]}


def feature(code, geometry):
    return {"type": "Feature", "properties": {"code": code}, "geometry": geometry}


def collection(*features, **extra):
    return {"type": "FeatureCollection", "features": list(features), **extra}


def three_squares(prefix="Q", west=-100.0):
    return collection(*(feature(f"{prefix}-{i}", square(west + i * 0.02, 20.0)) for i in range(3)))


def outcomes(features, existing_codes=(), existing=()):
    rows = evaluate_features(
        features, "code", ExistingQuadrants(set(existing_codes), list(existing))
    )
    return [(row["outcome"], row["error_code"]) for row in rows]


BOWTIE = {"type": "Polygon", "coordinates": [[[0, 0], [1, 1], [0, 1], [1, 0], [0, 0]]]}
OPEN_RING = {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 1]]]}
THREE_D = {"type": "Polygon", "coordinates": [[[0, 0, 5], [1, 0, 5], [1, 1, 5], [0, 0, 5]]]}
DATELINE = {"type": "Polygon", "coordinates": [[[179, 0], [-179, 0], [-179, 1], [179, 0]]]}


@pytest.mark.parametrize(
    ("geometry", "code"),
    [
        (BOWTIE, "geometry_invalid"),
        (OPEN_RING, "geometry_invalid"),
        (THREE_D, "geometry_3d"),
        (DATELINE, "geometry_antimeridian"),
        ({"type": "Point", "coordinates": [0, 0]}, "geometry_type_unsupported"),
        ({"type": "MultiPolygon", "coordinates": [[], []]}, "geometry_multipart"),
    ],
)
def test_bad_geometries_get_their_code(geometry, code):
    assert outcomes([feature("Q-1", geometry)]) == [("invalid", code)]


def test_single_part_multipolygon_codes_and_overlaps():
    single = {"type": "MultiPolygon", "coordinates": [square(0, 0)["coordinates"]]}
    assert outcomes([feature("Q-1", single)]) == [("valid", None)]
    assert outcomes([feature("", square(0, 0))]) == [("invalid", "quadrant_code_invalid")]
    assert outcomes(
        [feature("Q-1", square(0, 0)), feature("Q-1", square(1, 1))], existing_codes={"Q-9"}
    ) == [("valid", None), ("invalid", "quadrant_code_duplicate")]
    assert outcomes([feature("Q-9", square(0, 0))], existing_codes={"Q-9"}) == [
        ("invalid", "quadrant_code_duplicate")
    ]
    # Shared edges are fine; overlapping interiors are refused with the other code.
    assert outcomes([feature("Q-1", square(0, 0)), feature("Q-2", square(0.01, 0))]) == [
        ("valid", None),
        ("valid", None),
    ]
    rows = evaluate_features(
        [feature("Q-1", square(0, 0)), feature("Q-2", square(0.005, 0))],
        "code",
        ExistingQuadrants(set(), []),
    )
    assert [row["params"] for row in rows] == [
        {"other_code": "Q-2", "other_index": 1},
        {"other_code": "Q-1", "other_index": 0},
    ]
    rows = evaluate_features(
        [feature("Q-1", square(0, 0))],
        "code",
        ExistingQuadrants(set(), [("OLD-1", square(0.005, 0.005))]),
    )
    assert (rows[0]["error_code"], rows[0]["params"]) == (
        "quadrant_overlap",
        {"other_code": "OLD-1"},
    )


@pytest.mark.parametrize(
    ("document", "code"),
    [
        (b"not json", "import_format_invalid"),
        (json.dumps({"type": "Feature"}).encode(), "import_format_invalid"),
        (json.dumps(collection()).encode(), "import_empty"),
        (
            json.dumps(
                collection(
                    feature("Q-1", square(0, 0)),
                    crs={"type": "name", "properties": {"name": "EPSG:32616"}},
                )
            ).encode(),
            "import_crs_unsupported",
        ),
    ],
)
def test_file_level_errors(document, code):
    with pytest.raises(FieldValidationError) as error:
        read_feature_collection(document)
    assert error.value.fields["file"][0]["code"] == code


def test_feature_limit_is_configurable(settings):
    settings.QUADRANT_IMPORT_MAX_FEATURES = 2
    with pytest.raises(FieldValidationError) as error:
        read_feature_collection(json.dumps(three_squares()).encode())
    assert error.value.fields["file"][0] == {
        "code": "import_too_large",
        "params": {"max_bytes": settings.QUADRANT_IMPORT_MAX_BYTES, "max_features": 2},
    }
    crs84 = {"type": "name", "properties": {"name": "urn:ogc:def:crs:OGC:1.3:CRS84"}}
    assert (
        len(
            read_feature_collection(
                json.dumps(collection(feature("Q", square(0, 0)), crs=crs84)).encode()
            )
        )
        == 1
    )


# --- database -------------------------------------------------------------------------------


def publisher(organization=None):
    from organizations.models import Center, all_scope
    from tests.factories import MembershipFactory, ProfileFactory

    membership = (
        MembershipFactory(scope=all_scope())
        if organization is None
        else MembershipFactory(scope=all_scope(), organization=organization)
    )
    profile = ProfileFactory(
        organization=membership.organization,
        scope=all_scope(),
        permission_codes=["quadrant.read", "quadrant.publish"],
    )
    membership.profiles.add(profile)
    center = Center.objects.create(
        organization=membership.organization, code=f"C-{membership.pk.hex[:6]}", name="Center"
    )
    return membership, center


def upload(document, name="quadrants.geojson"):
    return SimpleUploadedFile(name, json.dumps(document).encode(), "application/geo+json")


def stage(api_client, membership, center, document):
    api_client.force_authenticate(membership.user)
    return api_client.post(
        URL, {"center": str(center.pk), "file": upload(document)}, format="multipart"
    )


def apply(api_client, staged):
    return api_client.post(
        f"{URL}{staged['id']}/apply/", {"expected_revision": staged["revision"]}, format="json"
    )


@pytest.mark.django_db
def test_three_valid_polygons_preview_then_apply_three_quadrants_with_versions(api_client):
    from geography.models import Quadrant, QuadrantImport, QuadrantVersion

    membership, center = publisher()
    staged = stage(api_client, membership, center, three_squares())
    assert staged.status_code == 201, staged.json()
    body = staged.json()
    assert body["status"] == "validated"
    assert [(row["code"], row["outcome"]) for row in body["features"]] == [
        ("Q-0", "valid"),
        ("Q-1", "valid"),
        ("Q-2", "valid"),
    ]
    assert (
        Quadrant.objects.filter(organization=membership.organization).count() == 0
    )  # preview only

    applied = apply(api_client, body)
    assert applied.status_code == 201, applied.json()
    versions = QuadrantVersion.objects.filter(organization=membership.organization)
    assert sorted(versions.values_list("quadrant__code", "revision")) == [
        ("Q-0", 1),
        ("Q-1", 1),
        ("Q-2", 1),
    ]
    assert set(applied.json()["quadrant_version_ids"]) == {
        str(pk) for pk in versions.values_list("pk", flat=True)
    }
    assert all(
        row.center_id == center.pk
        for row in Quadrant.objects.filter(organization=membership.organization)
    )

    again = apply(api_client, body)
    assert (again.status_code, again.json()["code"]) == (409, "quadrant_import_not_applicable")
    assert QuadrantImport.objects.get(pk=body["id"]).status == "validated"  # insert-only


@pytest.mark.django_db
@pytest.mark.parametrize("bad", ["overlap", "ring"])
def test_overlap_or_bad_ring_is_refused_and_creates_nothing(api_client, bad):
    from geography.models import Quadrant
    from geography.services import QuadrantCreation, create_quadrant

    membership, center = publisher()
    create_quadrant(center, QuadrantCreation(membership, "OLD-1", square(-99.5, 20.0)))
    wrong = (
        feature("Q-X", square(-99.495, 20.005)) if bad == "overlap" else feature("Q-X", OPEN_RING)
    )
    document = three_squares()
    document["features"].append(wrong)
    body = stage(api_client, membership, center, document).json()
    assert body["status"] == "failed"
    last = body["features"][-1]
    expected = (
        ("quadrant_overlap", {"other_code": "OLD-1"})
        if bad == "overlap"
        else ("geometry_invalid", {})
    )
    assert (last["error_code"], last["params"]) == expected
    refused = apply(api_client, body)
    assert (refused.status_code, refused.json()["code"]) == (409, "quadrant_import_not_applicable")
    assert list(
        Quadrant.objects.filter(organization=membership.organization).values_list("code", flat=True)
    ) == ["OLD-1"]


@pytest.mark.django_db
def test_a_quadrant_published_after_staging_makes_apply_conflict(api_client):
    from geography.models import Quadrant
    from geography.services import QuadrantCreation, create_quadrant

    membership, center = publisher()
    body = stage(api_client, membership, center, three_squares()).json()
    create_quadrant(center, QuadrantCreation(membership, "LATE-1", square(-90.0, 20.0)))
    refused = apply(api_client, body)
    assert (refused.status_code, refused.json()["code"]) == (409, "quadrant_revision_conflict")
    stale = api_client.post(
        f"{URL}{body['id']}/apply/", {"expected_revision": body["revision"] + 1}, format="json"
    )
    assert (stale.status_code, stale.json()["code"]) == (409, "quadrant_revision_conflict")
    assert Quadrant.objects.filter(organization=membership.organization).count() == 1


@pytest.mark.django_db
def test_imports_are_isolated_by_organization_and_permission(api_client, settings):
    from tests.factories import MembershipFactory

    membership, center = publisher()
    body = stage(api_client, membership, center, three_squares()).json()
    stranger, stranger_center = publisher()
    api_client.force_authenticate(stranger.user)
    assert api_client.get(f"{URL}{body['id']}/").status_code == 404
    assert apply(api_client, body).status_code == 404
    foreign_center = stage(api_client, stranger, center, three_squares())
    assert foreign_center.status_code == 404
    reader = MembershipFactory(organization=membership.organization)
    api_client.force_authenticate(reader.user)
    assert api_client.get(f"{URL}{body['id']}/").status_code == 403
    settings.QUADRANT_IMPORT_MAX_BYTES = 10
    too_large = stage(api_client, membership, center, three_squares())
    assert too_large.json()["fields"]["file"][0]["code"] == "import_too_large"
    assert stranger_center.organization_id != center.organization_id


@pytest.mark.django_db(transaction=True)
def test_two_imports_applied_at_once_on_one_center_give_one_success_and_one_conflict():
    from geography.exceptions import GeographyBusyError, QuadrantRevisionConflictError
    from geography.imports import ImportApplication, ImportUpload, apply_import, stage_import
    from geography.models import Quadrant
    from organizations.models import Membership

    membership, center = publisher()
    imports = [
        stage_import(ImportUpload(membership, center, upload(three_squares(prefix, west))))
        for prefix, west in (("A", -100.0), ("B", -99.0))
    ]
    barrier = threading.Barrier(2, timeout=10)
    committed = threading.Event()

    def writer(staged):
        member = Membership.objects.select_related("user", "organization").get(pk=membership.pk)
        change = ImportApplication(member, staged.pk, staged.base_revision)
        try:
            barrier.wait()
            try:
                apply_import(change)
            except GeographyBusyError:
                assert committed.wait(10)
                apply_import(change)
            committed.set()
        except QuadrantRevisionConflictError as error:
            return error.status_code
        else:
            return 201
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert sorted(executor.map(writer, imports)) == [201, 409]
    codes = sorted(
        Quadrant.objects.filter(organization=membership.organization).values_list("code", flat=True)
    )
    assert codes in (["A-0", "A-1", "A-2"], ["B-0", "B-1", "B-2"])
