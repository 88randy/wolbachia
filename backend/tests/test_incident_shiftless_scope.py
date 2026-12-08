"""A courier can always report a problem; without a shift it is scoped to the one granted center."""

from dataclasses import replace

import pytest

from field_sync.envelope import describe_payload
from incidents.models import Incident
from organizations.models import Center
from tests.factories import ShiftFactory
from tests.ovitrap_support import ingest, setup_field
from tests.test_incidents_b_06 import configured, source


@pytest.fixture
def case(monkeypatch, settings, tmp_path):
    settings.UPLOADS_PRIVATE_ROOT = tmp_path / "private"
    monkeypatch.setattr("incidents.services.server_now", lambda: source_time())
    monkeypatch.setattr("incidents.tasks.publish_incident_notices.delay", lambda *_args: None)
    return configured(setup_field())


def source_time():
    from tests.ovitrap_support import CAPTURED

    return CAPTURED


def shiftless(case, **envelope_changes):
    sent = source(case)
    payload = {key: value for key, value in sent.payload.items() if key != "scope"}
    return replace(
        sent, payload=payload, payload_info=describe_payload(payload), **envelope_changes
    )


def grant_centers(case, centers):
    membership = case.field.membership
    membership.scope = {
        "centers": {"mode": "selected", "ids": sorted(str(c) for c in centers)},
        "quadrants": {"mode": "all", "ids": []},
    }
    membership.save(update_fields=["scope"])


@pytest.mark.django_db
def test_shiftless_report_with_one_center_is_accepted_and_scoped_to_it(case):
    grant_centers(case, [case.field.point.center_id])
    result = ingest(case.field, shiftless(case))
    assert result.status != "in_review"
    assert Incident.objects.get().center_id == case.field.point.center_id


@pytest.mark.django_db
def test_shiftless_report_without_a_single_center_stays_in_review(case):
    # all-centers grant (the default fixture scope): not one center
    assert ingest(case.field, shiftless(case)).status == "in_review"
    second = Center.objects.create(
        organization=case.field.batch.organization, code="C-333", name="Second"
    )
    grant_centers(case, [case.field.point.center_id, second.pk])
    assert ingest(case.field, shiftless(case)).code == "incident_scope_unavailable"
    grant_centers(case, [])
    assert ingest(case.field, shiftless(case)).code == "incident_scope_unavailable"
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_a_granted_center_of_another_organization_never_resolves(case):
    foreign = Center.objects.create(
        organization=setup_field().batch.organization, code="C-999", name="Foreign"
    )
    grant_centers(case, [foreign.pk])
    assert ingest(case.field, shiftless(case)).code == "incident_scope_unavailable"
    assert Incident.objects.count() == 0


@pytest.mark.django_db
def test_an_inactive_center_does_not_resolve(case):
    Center.objects.filter(pk=case.field.point.center_id).update(is_active=False)
    grant_centers(case, [case.field.point.center_id])
    assert ingest(case.field, shiftless(case)).code == "incident_scope_unavailable"


@pytest.mark.django_db
def test_shift_linked_report_without_context_keeps_going_to_review(case):
    grant_centers(case, [case.field.point.center_id])
    shift = ShiftFactory(
        organization=case.field.batch.organization,
        courier=case.field.batch.user,
        device=case.field.batch.device,
    )
    result = ingest(case.field, shiftless(case, shift_id=shift.pk))
    assert result.code == "incident_scope_unavailable"
