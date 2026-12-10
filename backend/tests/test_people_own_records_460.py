"""Own certificates and evaluations with per-item subject visibility (#460)."""

from datetime import timedelta
from uuid import UUID, uuid4

import pytest
from django.db import IntegrityError, connection, transaction
from rest_framework.test import APIClient

from organizations.defaults import COURIER_CODES, SUPERVISOR_CODES
from organizations.models import Membership, all_scope
from people.models import SubjectVisibilityVersion
from people.services import PeopleWrite, write_people
from tests.people_support import (
    certify,
    evaluation_values,
    people_context,
    rubric_version,
    training_version,
    verified_training_evidence,
    write_person,
)
from tests.sync_support import make_phone
from uploads.access import UploadActor

API = "/api/v1"
SCORE_KEYS = {"score", "section_scores", "critical_responses"}


def widen(member):
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    for profile in member.profiles.all():
        profile.scope = all_scope()
        profile.save(update_fields=["scope"])


def courier(people, make_member, organization=None):
    organization = organization or people.organization
    phone = make_phone(make_member, organization, codes=COURIER_CODES)
    widen(Membership.objects.get(organization=organization, user=phone.user))
    return phone


def as_default_courier(people):
    """The fixture subject keeps its device session but holds exactly the default courier codes."""
    profile = people.subject.profiles.get()
    profile.permission_codes = list(COURIER_CODES)
    profile.save(update_fields=["permission_codes"])
    return people.phone


def certify_for(people, version, subject):
    return write_person(
        people,
        "certification.issue",
        {
            **people.context.lookups(),
            "subject_id": subject.pk,
            "training_version_id": version.pk,
            "valid_from": people.clock["now"] - timedelta(hours=1),
            "valid_to": people.clock["now"] + timedelta(days=2),
            "evidence_ids": [verified_training_evidence(people)],
            "issuer_reference": "Synthetic external verification",
            "attestation": "Verified synthetic fixture evidence",
        },
    )


def evaluate_for(people, rubric, subject):
    values = {**evaluation_values(people, rubric, score="90"), "subject_id": subject.pk}
    return write_person(people, "evaluation.create", values)


def publish(people, kind, item_id, level, parts=(), revision=0):
    operation = "training.visibility" if kind == "training" else "rubric.visibility"
    return write_person(
        people,
        operation,
        {"expected_revision": revision, "level": level, "parts": list(parts)},
        target=item_id,
    )


@pytest.fixture
def people(org_a, make_member, monkeypatch, settings, tmp_path):
    return people_context(org_a, make_member, monkeypatch, settings, tmp_path)


@pytest.mark.django_db(transaction=True)
def test_default_courier_reads_only_own_rows_with_conservative_defaults(people, make_member):
    phone = as_default_courier(people)
    other = courier(people, make_member)
    version = training_version(people)
    rubric = rubric_version(people)
    own_certificate = certify(people, version)
    certify_for(people, version, other.user)
    own_evaluation = write_person(people, "evaluation.create", evaluation_values(people, rubric))
    evaluate_for(people, rubric, other.user)

    trainings = phone.client.get(f"{API}/me/trainings/")
    assert trainings.status_code == 200, trainings.data
    assert [row["id"] for row in trainings.data["results"]] == [UUID(own_certificate["id"])]
    row = trainings.data["results"][0]
    # Default outcome_only for trainings: identity, course name and state; no dates or evidence.
    assert row["course"] == {"code": "B03-COURSE", "name": "Synthetic course"}
    assert row["state"] == "valid"
    assert row["center"]["code"] == "B03-C"
    assert row["quadrant"]["code"] == "B03-Q"
    assert not {"valid_from", "valid_to", "revoked_from", "evidence_count"} & row.keys()

    evaluations = phone.client.get(f"{API}/me/evaluations/")
    assert evaluations.status_code == 200, evaluations.data
    assert [row["id"] for row in evaluations.data["results"]] == [UUID(own_evaluation["id"])]
    row = evaluations.data["results"][0]
    assert row["rubric"] == {"code": "B03-RUBRIC", "name": "Synthetic rubric"}
    assert row["outcome"] == "low"
    assert not (SCORE_KEYS | {"observations", "evaluator_name", "history", "void"}) & row.keys()


@pytest.mark.django_db(transaction=True)
def test_no_parameter_names_another_subject(people, make_member):
    phone = as_default_courier(people)
    other = courier(people, make_member)
    rubric = rubric_version(people)
    evaluate_for(people, rubric, other.user)
    for path, query in (
        ("me/trainings/", {"subject": other.user.pk}),
        ("me/trainings/", {"subject_id": other.user.pk}),
        ("me/evaluations/", {"subject": other.user.pk}),
        ("me/evaluations/", {"center": people.center.pk}),
    ):
        answer = phone.client.get(f"{API}/{path}", query)
        assert answer.status_code == 400, answer.data
    # Office routes stay closed to the default courier, for any subject.
    assert phone.client.get(f"{API}/evaluations/", {"subject": other.user.pk}).status_code == 403
    assert phone.client.get(f"{API}/users/{other.user.pk}/trainings/").status_code == 403
    # The other courier's own read never includes the fixture subject's rows either.
    write_person(people, "evaluation.create", evaluation_values(people, rubric))
    assert other.client.get(f"{API}/me/evaluations/").data["count"] == 1


@pytest.mark.django_db(transaction=True)
def test_other_organization_rows_never_appear(people, org_b, make_member):
    phone = as_default_courier(people)
    rubric = rubric_version(people)
    write_person(people, "evaluation.create", evaluation_values(people, rubric))
    # The same person is also a member of org B, where they have no records.
    _, member_b = make_member(org_b, COURIER_CODES, user=phone.user)
    widen(member_b)
    # A pinned device session never reads org B, even when asked by header.
    refused = phone.client.get(f"{API}/me/evaluations/", HTTP_X_ORGANIZATION="org-b")
    assert refused.status_code == 403
    web = APIClient()
    web.force_authenticate(phone.user)
    in_b = web.get(f"{API}/me/evaluations/", HTTP_X_ORGANIZATION="org-b")
    assert in_b.status_code == 200, in_b.data
    assert in_b.data["count"] == 0
    in_a = web.get(f"{API}/me/evaluations/", HTTP_X_ORGANIZATION="org-a")
    assert in_a.data["count"] == 1


@pytest.mark.django_db(transaction=True)
def test_deactivated_membership_is_refused(people):
    phone = as_default_courier(people)
    people.subject.is_active = False
    people.subject.save(update_fields=["is_active"])
    assert phone.client.get(f"{API}/me/trainings/").status_code in {401, 403}
    assert phone.client.get(f"{API}/me/evaluations/").status_code in {401, 403}


@pytest.mark.django_db(transaction=True)
def test_each_evaluation_visibility_level_projects_only_allowed_parts(people):
    phone = as_default_courier(people)
    rubric = rubric_version(people)
    write_person(people, "evaluation.create", evaluation_values(people, rubric))

    def row():
        answer = phone.client.get(f"{API}/me/evaluations/")
        assert answer.status_code == 200, answer.data
        return answer.data["results"][0]

    publish(people, "evaluation_rubric", rubric.rubric_id, "outcome_only")
    assert not SCORE_KEYS & row().keys()
    assert row()["outcome"] == "low"

    publish(people, "evaluation_rubric", rubric.rubric_id, "selected", ["score"], revision=1)
    selected = row()
    assert {"score", "outcome"} <= selected.keys()
    assert not {"section_scores", "critical_responses", "observations", "history"} & (
        selected.keys()
    )

    publish(people, "evaluation_rubric", rubric.rubric_id, "full", revision=2)
    full = row()
    assert {
        "outcome",
        "score",
        "section_scores",
        "critical_responses",
        "observations",
        "evaluator_name",
        "history",
        "void",
    } <= full.keys()
    assert full["history"][0]["revision"] == 1


@pytest.mark.django_db(transaction=True)
def test_training_visibility_full_adds_validity_and_evidence_summary(people):
    phone = as_default_courier(people)
    version = training_version(people)
    certify(people, version)
    publish(people, "training", version.training_id, "full")
    row = phone.client.get(f"{API}/me/trainings/").data["results"][0]
    assert {"valid_from", "valid_to", "revoked_from", "state"} <= row.keys()
    assert row["evidence_count"] == 1
    publish(people, "training", version.training_id, "selected", ["validity"], revision=1)
    row = phone.client.get(f"{API}/me/trainings/").data["results"][0]
    assert "valid_to" in row
    assert "evidence_count" not in row


@pytest.mark.django_db(transaction=True)
def test_visibility_publish_needs_training_manage_and_lists_history(people, make_member):
    rubric = rubric_version(people)
    url = f"{API}/evaluation-rubrics/{rubric.rubric_id}/visibility/"
    body = {"command_id": str(uuid4()), "expected_revision": 0, "level": "full"}
    for codes in (COURIER_CODES, SUPERVISOR_CODES):
        user, member = make_member(people.organization, codes)
        widen(member)
        client = APIClient()
        client.force_authenticate(user)
        assert client.post(url, body, format="json").status_code == 403
        assert client.get(url).status_code == 403

    manager = APIClient()
    manager.force_authenticate(people.actor.user)
    default = manager.get(url)
    assert default.status_code == 200, default.data
    assert default.data["is_default"] is True
    assert default.data["level"] == "outcome_only"
    assert manager.post(url, body, format="json").status_code == 201
    stale = manager.post(url, {**body, "command_id": str(uuid4())}, format="json")
    assert stale.status_code == 409
    current = manager.get(url).data
    assert current["revision"] == 1
    assert current["level"] == "full"
    assert current["history"][0]["author_name"]
    assert current["history"][0]["created_at"]


@pytest.mark.django_db(transaction=True)
def test_visibility_part_validation(people):
    version = training_version(people)
    manager = APIClient()
    manager.force_authenticate(people.actor.user)
    url = f"{API}/trainings/{version.training_id}/visibility/"
    base = {"expected_revision": 0, "level": "selected"}
    empty = manager.post(url, {**base, "command_id": str(uuid4()), "parts": []}, format="json")
    assert empty.status_code == 400
    assert "visibility_parts_required" in str(empty.data)
    unknown = manager.post(
        url, {**base, "command_id": str(uuid4()), "parts": ["score"]}, format="json"
    )
    assert unknown.status_code == 400
    assert "visibility_part_unknown" in str(unknown.data)
    assert "score" in str(unknown.data)
    # A training id under the rubric route is another item kind: opaque 404.
    wrong = manager.get(f"{API}/evaluation-rubrics/{version.training_id}/visibility/")
    assert wrong.status_code == 404


@pytest.mark.django_db(transaction=True)
def test_visibility_rows_are_insert_only_and_same_organization(people, org_b):
    version = training_version(people)
    publish(people, "training", version.training_id, "full")
    row = SubjectVisibilityVersion.objects.get()
    with pytest.raises(IntegrityError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            "UPDATE people_subjectvisibilityversion SET level='outcome_only' WHERE id=%s", [row.pk]
        )
    with pytest.raises(IntegrityError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO people_subjectvisibilityversion "
            "(id, created_at, organization_id, created_by_id, item_kind, item_id, revision, "
            "level, parts, effective_from) VALUES (%s, now(), %s, %s, 'training', %s, 2, "
            "'full', '[]', now())",
            [uuid4(), org_b.pk, people.actor.user.pk, version.training_id],
        )


@pytest.mark.django_db(transaction=True)
def test_visibility_command_replays_exactly(people):
    version = training_version(people)
    identifier = uuid4()
    values = {"expected_revision": 0, "level": "outcome_only", "parts": []}
    body = {"command_id": str(identifier), **values}
    command = PeopleWrite(
        UploadActor(people.actor.user, people.organization),
        identifier,
        "training.visibility",
        values,
        body,
        version.training_id,
    )
    assert write_people(command) == write_people(command)
    assert SubjectVisibilityVersion.objects.count() == 1
