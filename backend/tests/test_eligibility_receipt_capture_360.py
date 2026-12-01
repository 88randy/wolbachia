"""Capture-only changes never mint another self qualification proof or feed row."""

from dataclasses import replace

import pytest

from field_sync.models import CourierChange
from ovitraps.models import OvitrapReading
from people.models import EligibilityAssessmentReceipt
from tests.ovitrap_support import envelope, ingest
from tests.people_support import certify, people_context, require_training, training_version
from tests.releases_support import accept_release, release_setup
from tests.review_support import audit_current_membership
from tests.test_bundle_producers_196 import phone_for
from tests.test_lab_samples_b_21 import collect, sample_command
from tests.test_lab_samples_b_21 import samples_context as samples_context_fixture

samples_context = samples_context_fixture
pytestmark = pytest.mark.django_db(transaction=True)
BOOTSTRAP = "/api/v1/field/bootstrap/"


def publication_state(phone):
    answer = phone.client.get(BOOTSTRAP)
    assert answer.status_code == 200, answer.data
    receipts = set(
        EligibilityAssessmentReceipt.objects.filter(subject=phone.user).values_list("pk", flat=True)
    )
    changes = set(
        CourierChange.objects.filter(courier=phone.user, kind="eligibility").values_list(
            "pk", flat=True
        )
    )
    return answer.data, (answer.data["eligibility"], receipts, changes)


def test_reading_collection_and_lab_receipt_do_not_churn_eligibility(
    samples_context, make_member, monkeypatch, settings, tmp_path
):
    context = samples_context
    field = context.field
    field.profile.permission_codes.append("field.bootstrap")
    field.profile.revision += 1
    field.profile.save(update_fields=["permission_codes", "revision"])
    audit_current_membership(field.membership)
    people = people_context(field.batch.organization, make_member, monkeypatch, settings, tmp_path)
    context.clock = people.clock
    field.batch = replace(
        field.batch, sent_at=context.clock["now"], received_at=context.clock["now"]
    )
    people.phone = phone_for(field.batch)
    people.subject = field.membership
    version = training_version(people)
    require_training(people, version)
    certify(people, version)
    first, original = publication_state(people.phone)
    assert first["eligibility"][0]["training_eligible"]
    reading = envelope(
        field,
        "ovitrap.check",
        device_time=context.clock["now"],
        payload={"bag_code": "B-360-NEW"},
    )
    assert ingest(field, reading).status == "accepted"
    context.reading = OvitrapReading.objects.get(event_id=reading.id)
    after_reading, same = publication_state(people.phone)
    assert after_reading["sample_capture"]["version"] != first["sample_capture"]["version"]
    assert same == original
    sample, _source = collect(context)
    _after_collection, same = publication_state(people.phone)
    assert same == original
    sample_command(context, sample, "receive")
    after_receipt, same = publication_state(people.phone)
    assert after_receipt["sample_capture"]["version"] != after_reading["sample_capture"]["version"]
    assert same == original


def test_reviewed_release_and_custody_change_do_not_churn_eligibility(
    org_a, make_member, monkeypatch, settings, tmp_path
):
    context = release_setup(org_a, make_member, monkeypatch, settings, tmp_path)
    first, original = publication_state(context.phone)
    assert first["eligibility"][0]["training_eligible"]
    accept_release(context)
    after, same = publication_state(context.phone)
    assert after["permits"][0]["capture"]["version"] != first["permits"][0]["capture"]["version"]
    assert same == original
