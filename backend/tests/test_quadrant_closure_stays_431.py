"""#431 decision 6 (SUP-09-G1): a closed quadrant stays closed until someone explicitly reopens it."""

from dataclasses import replace
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from field_sync.models import CourierChange
from geography.decisions.closure import ReopenRequest, close_quadrant, readiness, reopen_quadrant
from geography.decisions.exceptions import GeographyDecisionConflictError
from geography.decisions.models import QuadrantClosure, QuadrantClosureVoid
from geography.models import QuadrantVersion
from geography.services import (
    PointCreation,
    PointResolution,
    QuadrantPublication,
    create_sampling_point,
    publish_quadrant,
)
from tests.ovitrap_support import CAPTURED, envelope, ingest
from tests.test_geography_decisions_b_33 import field  # noqa: F401

pytestmark = pytest.mark.django_db
REASON = "Synthetic reopening reason for the quadrant"
HOUR = timedelta(hours=1)


@pytest.fixture
def closed(field, monkeypatch):  # noqa: F811
    field.profile.permission_codes += ["quadrant.publish", "sampling_point.create"]
    field.profile.save()
    monkeypatch.setattr(timezone, "now", lambda: CAPTURED + HOUR)
    field.closure = close_quadrant(field.actor, field.quadrant.pk, 1)
    return field


def publish_next(field, revision):  # noqa: F811
    resolutions: tuple[PointResolution, ...] = ()
    return publish_quadrant(
        field.quadrant,
        QuadrantPublication(field.membership, revision, field.epoch.geometry, resolutions),
    )


def feed_rows(field):  # noqa: F811
    rows = CourierChange.objects.filter(
        organization=field.batch.organization, resource_type="quadrant"
    ).order_by("sequence")
    return [(row.payload["revision"], row.payload["is_closed"]) for row in rows]


def late_capture(field, monkeypatch):  # noqa: F811
    at = CAPTURED + 3 * HOUR
    monkeypatch.setattr(timezone, "now", lambda: at)
    field.batch = replace(field.batch, sent_at=at, received_at=at)
    return ingest(field, envelope(field, device_time=at))


def test_a_new_version_of_a_closed_quadrant_inherits_the_closure(closed, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: CAPTURED + 2 * HOUR)
    version = publish_next(closed, 1)
    assert version.revision == 2
    state = readiness(closed.actor, closed.quadrant)
    assert (state["is_closed"], state["revision"]) == (True, 2)
    assert state["closure"].readiness_snapshot["inherited_from"] == str(closed.closure.pk)
    assert state["closure"].quadrant_version_id == version.pk
    assert feed_rows(closed)[-1] == (2, True)
    result = late_capture(closed, monkeypatch)
    assert (result.status, result.code) == ("in_review", "captured_after_quadrant_close")


def test_a_new_point_in_a_closed_quadrant_keeps_it_closed(closed, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: CAPTURED + 2 * HOUR)
    create_sampling_point(
        closed.point.block, PointCreation(closed.membership, "P-431-NEW", [-99.9902, 20.0052])
    )
    assert readiness(closed.actor, closed.quadrant)["is_closed"] is True
    result = late_capture(closed, monkeypatch)
    assert result.status == "in_review"


def test_reopening_is_explicit_recorded_and_lets_captures_in_again(closed, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: CAPTURED + 2 * HOUR)
    publish_next(closed, 1)
    with pytest.raises(ValidationError):
        reopen_quadrant(closed.actor, closed.quadrant.pk, ReopenRequest(2, "short"))
    with pytest.raises(GeographyDecisionConflictError):
        reopen_quadrant(closed.actor, closed.quadrant.pk, ReopenRequest(1, REASON))
    assert readiness(closed.actor, closed.quadrant)["is_closed"] is True

    reopening = reopen_quadrant(closed.actor, closed.quadrant.pk, ReopenRequest(2, REASON))

    assert (reopening.reason, reopening.created_by_id) == (REASON, closed.actor.user.pk)
    assert readiness(closed.actor, closed.quadrant)["is_closed"] is False
    assert feed_rows(closed)[-1] == (2, False)
    assert QuadrantClosure.objects.count() == 2  # nothing is deleted
    assert QuadrantClosureVoid.objects.count() == 1
    with pytest.raises(GeographyDecisionConflictError):  # already open
        reopen_quadrant(closed.actor, closed.quadrant.pk, ReopenRequest(2, REASON))
    assert late_capture(closed, monkeypatch).status == "accepted"


def test_a_reopened_epoch_can_be_closed_again(closed, monkeypatch):
    reopen_quadrant(closed.actor, closed.quadrant.pk, ReopenRequest(1, REASON))
    again = close_quadrant(closed.actor, closed.quadrant.pk, 1)
    assert again.pk != closed.closure.pk
    assert QuadrantClosure.live().filter(quadrant_version_id=closed.epoch.pk).count() == 1
    assert QuadrantVersion.objects.filter(quadrant=closed.quadrant).count() == 1


def test_reopen_endpoint_needs_the_close_grant_and_hides_other_organizations(
    closed, api_client, make_member, org_b
):
    url = f"/api/v1/quadrants/{closed.quadrant.pk}/reopen/"
    body = {"expected_revision": 1, "reason": REASON}
    foreign, _member = make_member(org_b, ["quadrant.close"])
    api_client.force_authenticate(foreign)
    assert api_client.post(url, body, format="json").status_code == 404
    reader, _member = make_member(closed.batch.organization, ["quadrant.read"])
    api_client.force_authenticate(reader)
    assert api_client.post(url, body, format="json").status_code == 403

    api_client.force_authenticate(closed.actor.user)
    detail = api_client.get(f"/api/v1/quadrants/{closed.quadrant.pk}/").json()
    assert detail["current_version"]["is_closed"] is True
    assert detail["current_version"]["closure"]["created_by"] == str(closed.actor.user.pk)
    response = api_client.post(url, body, format="json")
    assert response.status_code == 201
    assert response.json()["reason"] == REASON
    detail = api_client.get(f"/api/v1/quadrants/{closed.quadrant.pk}/").json()
    assert detail["current_version"]["is_closed"] is False
