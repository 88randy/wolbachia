"""B-25 labels disclose current authorized identities and retain immutable print facts."""

import hashlib
from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.conf import settings
from django.db import DatabaseError, connection, transaction
from django.http import Http404
from django.test.utils import CaptureQueriesContext
from rest_framework.exceptions import PermissionDenied
from rest_framework.throttling import SimpleRateThrottle

from catalogs.seeds import seed_default_catalogs
from organizations.models import all_scope
from ovitraps.models import Bag, Ovitrap
from releases.services import create_release_device
from reporting.exceptions import LabelIdentityTooLargeError
from reporting.models import LabelPrintReceipt
from reporting.selectors import label_prints, label_subject
from reporting.services import LabelOptions, LabelTarget, request_label_pdf
from tests.factories import MembershipFactory, ProfileFactory
from tests.inventory_support import inventory_context
from tests.test_lab_samples_b_21 import collect
from tests.test_lab_samples_b_21 import samples_context as samples_context
from tests.test_label_pdf import page_texts
from uploads.access import UploadActor

pytestmark = pytest.mark.django_db

READ_CODES = {
    "lot": "lot.read",
    "ovitrap": "ovitrap.read",
    "bag": "reading.read",
    "release-device": "release.read",
    "sample": "sample.read",
}
LABEL_CODES = {kind: f"{kind.replace('-', '_')}.label" for kind in READ_CODES}
RESOURCES = {
    "lot": "lots",
    "ovitrap": "ovitraps",
    "bag": "bags",
    "release-device": "release-devices",
    "sample": "wolbachia-samples",
}


@pytest.fixture
def labels(samples_context, make_member):
    context = samples_context
    sample, _capture = collect(context, code="S-121")
    organization = context.actor.organization
    organization.name = "Test Lab"
    organization.label_phone = "555-0100"
    organization.save(update_fields=["name", "label_phone"])
    quadrant = context.field.point.block.quadrant
    stock = inventory_context(organization, make_member, biological=True, quadrant=quadrant)
    stock.profile.permission_codes.append("permit.manage")
    stock.profile.save(update_fields=["permission_codes"])
    device = create_release_device(
        stock.actor,
        {"code": "D-121", "quadrant_id": quadrant.pk, "source_lot_id": stock.lot.pk},
    )
    profile = context.field.profile
    profile.permission_codes = list(
        dict.fromkeys([*profile.permission_codes, *READ_CODES.values(), *LABEL_CODES.values()])
    )
    profile.save(update_fields=["permission_codes"])
    ovitrap = Ovitrap.objects.get(client_uuid=context.field.identity)
    subjects = {
        "lot": stock.lot,
        "ovitrap": ovitrap,
        "bag": Bag.objects.get(reading=context.reading),
        "release-device": device,
        "sample": sample,
    }
    identities = {kind: subject.pk for kind, subject in subjects.items()}
    identities["ovitrap"] = ovitrap.client_uuid
    return SimpleNamespace(
        actor=context.actor,
        profile=profile,
        member=context.field.membership,
        quadrant=quadrant,
        subjects=subjects,
        identities=identities,
    )


def label_url(labels, kind, action="labels"):
    return f"/api/v1/{RESOURCES[kind]}/{labels.identities[kind]}/{action}/"


def test_all_five_pdf_routes_retain_exact_bytes_and_expose_scoped_history(labels, api_client):
    api_client.force_authenticate(labels.actor.user)
    for kind, subject in labels.subjects.items():
        response = api_client.get(label_url(labels, kind), {"format": "pdf", "quantity": 2})
        assert response.status_code == 200, (kind, response.content)
        assert response["Content-Type"] == "application/pdf"
        assert response["Cache-Control"] == "private, no-store"
        assert response["X-Content-Type-Options"] == "nosniff"
        assert response["Content-Disposition"].startswith("attachment;")
        texts = page_texts(response.content)
        assert len(texts) == 2
        assert subject.code in texts[0]
        receipt = LabelPrintReceipt.objects.get(resource_type=kind)
        assert receipt.resource_id == labels.identities[kind]
        assert receipt.code == subject.code
        assert receipt.created_by_id == labels.actor.user.pk
        assert receipt.quantity == 2
        assert receipt.artifact_sha256 == hashlib.sha256(response.content).hexdigest()
        history = api_client.get(label_url(labels, kind, "label-prints"))
        assert history.status_code == 200, history.content
        assert history.json()["count"] == 1
        assert history.json()["results"][0]["id"] == str(receipt.pk)


def test_each_label_requires_both_current_read_and_label_permission(labels):
    original = labels.profile.permission_codes[:]
    for kind in READ_CODES:
        for missing in (READ_CODES[kind], LABEL_CODES[kind]):
            labels.profile.permission_codes = [code for code in original if code != missing]
            labels.profile.save(update_fields=["permission_codes"])
            with pytest.raises(PermissionDenied):
                label_subject(labels.actor, kind, labels.identities[kind])
        labels.profile.permission_codes = original
        labels.profile.save(update_fields=["permission_codes"])
    assert not LabelPrintReceipt.objects.exists()


def foreign_member():
    member = MembershipFactory(scope=all_scope())
    member.profiles.add(
        ProfileFactory(
            organization=member.organization,
            scope=all_scope(),
            permission_codes=[*READ_CODES.values(), *LABEL_CODES.values()],
        )
    )
    return member


def test_each_label_hides_foreign_organization_and_unknown_identity(labels):
    member = foreign_member()
    foreign_actor = UploadActor(member.user, member.organization)
    for kind in READ_CODES:
        with pytest.raises(Http404):
            label_subject(foreign_actor, kind, labels.identities[kind])
        with pytest.raises(Http404):
            label_subject(labels.actor, kind, uuid4())


@pytest.mark.parametrize("dimension", ["centers", "quadrants"])
def test_each_label_intersects_both_actions_with_the_actual_scope_pair(labels, dimension):
    labels.profile.scope = all_scope()
    labels.profile.scope[dimension] = {"mode": "selected", "ids": [str(uuid4())]}
    labels.profile.save(update_fields=["scope"])
    for kind in READ_CODES:
        with pytest.raises(Http404):
            label_subject(labels.actor, kind, labels.identities[kind])


def test_label_action_cannot_borrow_a_read_grants_scope(labels):
    labels.profile.permission_codes = list(READ_CODES.values())
    labels.profile.save(update_fields=["permission_codes"])
    narrow = all_scope()
    narrow["quadrants"] = {"mode": "none", "ids": []}
    labels.member.profiles.add(
        ProfileFactory(
            organization=labels.actor.organization,
            scope=narrow,
            permission_codes=list(LABEL_CODES.values()),
        )
    )
    for kind in READ_CODES:
        with pytest.raises(Http404):
            label_subject(labels.actor, kind, labels.identities[kind])


def test_reprints_append_receipts_and_recheck_current_history_authority(labels):
    identity = labels.identities["bag"]
    request_label_pdf(labels.actor, LabelTarget("bag", identity), LabelOptions())
    first = label_prints(labels.actor, "bag", identity).get()
    seed_default_catalogs(labels.actor.organization)
    request_label_pdf(
        labels.actor,
        LabelTarget("bag", identity),
        LabelOptions(quantity=3, paper="letter", reason="damaged"),
    )
    receipts = list(label_prints(labels.actor, "bag", identity))
    assert len(receipts) == 2
    assert {receipt.quantity for receipt in receipts} == {1, 3}
    first.refresh_from_db()
    assert first.quantity == 1
    labels.profile.permission_codes.remove("bag.label")
    labels.profile.save(update_fields=["permission_codes"])
    with pytest.raises(PermissionDenied):
        request_label_pdf(labels.actor, LabelTarget("bag", identity), LabelOptions())
    with pytest.raises(PermissionDenied):
        label_prints(labels.actor, "bag", identity)
    assert LabelPrintReceipt.objects.count() == 2


def test_permission_revoked_during_render_prevents_pdf_delivery_and_receipt(labels, monkeypatch):
    from reporting import services

    render = services.render_labels

    def revoke_after_render(content, quantity, paper):
        artifact = render(content, quantity, paper)
        labels.profile.permission_codes.remove("lot.label")
        labels.profile.save(update_fields=["permission_codes"])
        return artifact

    monkeypatch.setattr(services, "render_labels", revoke_after_render)
    with pytest.raises(PermissionDenied):
        request_label_pdf(
            labels.actor, LabelTarget("lot", labels.identities["lot"]), LabelOptions()
        )
    assert not LabelPrintReceipt.objects.exists()


def test_label_negotiation_validation_and_default_deny_errors_are_json(labels, api_client):
    api_client.force_authenticate(labels.actor.user)
    url = label_url(labels, "bag")
    for query, status in (
        ({"format": "pdf", "quantity": 0}, 400),
        ({"format": "pdf", "quantity": 201}, 400),
        ({"format": "pdf", "paper": "a3"}, 400),
        ({"format": "csv"}, 406),
    ):
        response = api_client.get(url, query, HTTP_ACCEPT="application/pdf")
        assert response.status_code == status, response.content
        assert response["Content-Type"] == "application/json"
        assert response.json()["code"] in {"validation_error", "not_acceptable"}
    assert api_client.get(url, HTTP_ACCEPT="application/json").status_code == 406
    assert api_client.head(url).status_code == 405
    for action in ("labels", "label-prints"):
        response = api_client.get(f"/api/v1/bags/not-a-uuid/{action}/")
        assert response.status_code == 404
        assert response["Content-Type"] == "application/json"
        assert response.json()["code"] == "not_found"
    foreign = foreign_member()
    api_client.force_authenticate(foreign.user)
    for kind in READ_CODES:
        for action in ("labels", "label-prints"):
            response = api_client.get(label_url(labels, kind, action))
            assert response.status_code == 404, (kind, action)
            assert response["Content-Type"] == "application/json"
            assert response.json()["code"] == "not_found"
    api_client.force_authenticate(labels.actor.user)
    assert not LabelPrintReceipt.objects.exists()
    response = api_client.get(url)
    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    labels.profile.permission_codes.remove("bag.label")
    labels.profile.save(update_fields=["permission_codes"])
    response = api_client.get(url, {"format": "pdf"}, HTTP_ACCEPT="application/pdf")
    assert response.status_code == 403
    assert response["Content-Type"] == "application/json"
    assert response.json()["code"] == "permission_denied"


def test_bag_pdf_has_boolean_field_observations_without_collector_or_numeric_lab_result(labels):
    artifact = request_label_pdf(
        labels.actor, LabelTarget("bag", labels.identities["bag"]), LabelOptions()
    )
    (text,) = page_texts(artifact)
    assert "Papeleta presente: Sí" in text
    assert "Tiene huevos: Sí" in text
    for forbidden in ("egg_count", "Colector", labels.actor.user.username, "RFC"):
        assert forbidden not in text


def test_render_and_history_queries_are_bounded_independently_of_quantity(labels, api_client):
    kind, identity = "lot", labels.identities["lot"]
    seed_default_catalogs(labels.actor.organization)
    reprint = {"reason": "damaged"}
    with CaptureQueriesContext(connection) as one_queries:
        request_label_pdf(labels.actor, LabelTarget(kind, identity), LabelOptions())
    with CaptureQueriesContext(connection) as many_queries:
        request_label_pdf(
            labels.actor, LabelTarget(kind, identity), LabelOptions(quantity=20, **reprint)
        )
    assert len(many_queries) == len(one_queries)
    assert len(many_queries) <= 35
    assert all("NOWAIT" not in query["sql"] for query in many_queries)
    api_client.force_authenticate(labels.actor.user)
    history = label_url(labels, kind, "label-prints")
    with CaptureQueriesContext(connection) as one_page:
        one = api_client.get(history, {"page_size": 1})
    with CaptureQueriesContext(connection) as all_pages:
        many = api_client.get(history, {"page_size": 2})
    assert one.status_code == many.status_code == 200
    assert many.json()["count"] == 2
    assert len(all_pages) == len(one_page)
    assert len(all_pages) <= 20


def receipt_values(member, **changes):
    return {
        "organization": member.organization,
        "created_by": member.user,
        "resource_type": "lot",
        "resource_id": uuid4(),
        "code": "L-0121",
        "template_version": "w19-v1",
        "paper": "label",
        "quantity": 1,
        "width_mm": 100,
        "height_mm": 60,
        "artifact_sha256": "0" * 64,
        **changes,
    }


@pytest.mark.parametrize("mutation", ["update", "delete", "truncate"])
def test_database_preserves_label_print_receipts(mutation):
    LabelPrintReceipt.objects.create(**receipt_values(MembershipFactory()))
    statements = {
        "update": "UPDATE reporting_labelprintreceipt SET quantity = 2",
        "delete": "DELETE FROM reporting_labelprintreceipt",
        "truncate": "TRUNCATE reporting_labelprintreceipt",
    }
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(statements[mutation])
    assert LabelPrintReceipt.objects.get().quantity == 1


def test_database_rejects_a_label_receipt_author_from_another_organization():
    member = MembershipFactory()
    stranger = MembershipFactory()
    with pytest.raises(DatabaseError), transaction.atomic():
        LabelPrintReceipt.objects.create(**receipt_values(member, created_by=stranger.user))
    assert not LabelPrintReceipt.objects.exists()


def test_label_requests_share_the_scoped_labels_throttle(labels, api_client, monkeypatch):
    monkeypatch.setitem(SimpleRateThrottle.THROTTLE_RATES, "labels", "2/hour")
    monkeypatch.setattr(SimpleRateThrottle, "timer", lambda _: 1000.0)
    api_client.force_authenticate(labels.actor.user)
    seed_default_catalogs(labels.actor.organization)
    prints = [{}, {"reason": "lost"}, {"reason": "lost"}]
    statuses = [api_client.get(label_url(labels, "lot"), query).status_code for query in prints]
    assert statuses == [200, 200, 429]
    rejected = api_client.get(label_url(labels, "bag"))
    assert (rejected.status_code, rejected.json()["code"]) == (429, "throttled")
    assert LabelPrintReceipt.objects.count() == 2
    assert settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]["labels"]


def test_an_identity_that_cannot_fit_is_a_409_blocked_by_without_receipt(
    labels, api_client, monkeypatch
):
    from reporting import services

    def too_large(content, quantity, paper):
        raise LabelIdentityTooLargeError

    monkeypatch.setattr(services, "render_labels", too_large)
    api_client.force_authenticate(labels.actor.user)
    response = api_client.get(label_url(labels, "sample"))
    assert response.status_code == 409
    body = response.json()
    assert body["code"] == "label_identity_too_large"
    assert body["blocked_by"][0]["reason"] == "label_identity_too_large"
    assert "fields" not in body
    assert not LabelPrintReceipt.objects.exists()
