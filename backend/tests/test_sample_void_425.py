"""Sample void provenance preserves personnel scope and bounded page queries."""

from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from accounts.models import Personnel
from core.services import void_record
from organizations.models import Profile, all_scope
from tests.test_lab_samples_b_21 import collect
from tests.test_lab_samples_b_21 import samples_context as sample_context_fixture

samples_context = sample_context_fixture

URL = "/api/v1/wolbachia-samples/"
FILTERS = {
    "dashboard": "prevalence",
    "date_from": "2026-02-04",
    "date_to": "2026-02-04",
}
REASON = "Synthetic captured correction detail"


@pytest.mark.django_db
@pytest.mark.parametrize("boundary", ["allowed", "no_lookup", "broad_only", "center", "quadrant"])
def test_sample_void_author_requires_lookup_over_the_personnel_pair(
    samples_context, api_client, make_member, boundary
):
    context = samples_context
    sample, _ = collect(context)
    Personnel.objects.create(
        organization=context.actor.organization,
        membership=context.field.membership,
        center_id=sample.center_id,
        quadrant_id=sample.quadrant_id,
        display_name="Synthetic void author",
        created_by=context.actor.user,
    )
    codes = ["sample.read"]
    if boundary != "no_lookup":
        codes.append("user.read" if boundary == "broad_only" else "user.lookup")
    reader, member = make_member(context.actor.organization, codes)
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    lookup_profile = member.profiles.get()
    lookup_profile.permission_codes = [code for code in codes if code != "sample.read"]
    lookup_profile.scope = all_scope()
    if boundary in {"center", "quadrant"}:
        lookup_profile.scope[boundary + "s"] = {"mode": "selected", "ids": [str(uuid4())]}
    lookup_profile.save(update_fields=["permission_codes", "scope"])
    sample_profile = Profile.objects.create(
        organization=context.actor.organization,
        slug=f"sample-reader-{boundary}",
        permission_codes=["sample.read"],
        scope=all_scope(),
    )
    member.profiles.add(sample_profile)
    api_client.force_authenticate(reader)
    detail = api_client.get(f"{URL}{sample.pk}/")
    assert detail.status_code == 200
    for field in ("voided_at", "voided_by_name", "void_reason_code", "void_reason"):
        assert detail.json()[field] is None

    void_record(sample.event, context.actor.user, REASON, "other")
    detail = api_client.get(f"{URL}{sample.pk}/")
    assert detail.status_code == 200
    projection = detail.json()
    assert projection["voided_at"] == context.clock["now"].isoformat()
    assert projection["void_reason_code"] == "other"
    assert projection["void_reason"] == REASON
    assert projection["voided_by_name"] == (
        "Synthetic void author" if boundary == "allowed" else None
    )
    listed = api_client.get(URL, {"code": sample.code, "include_voided": True})
    assert listed.status_code == 200
    assert listed.json()["results"] == [projection]


@pytest.mark.django_db
@pytest.mark.parametrize("filters", [{"include_voided": True}, FILTERS])
def test_sample_void_author_queries_do_not_grow_with_the_page(
    samples_context, api_client, make_member, filters
):
    context = samples_context
    profile = context.field.profile
    profile.permission_codes.extend(["analytics.wolbachia.read", "user.lookup"])
    profile.save(update_fields=["permission_codes"])
    names = set()
    for index in range(4):
        sample, _ = collect(context, code=f"VOID-425-{index}")
        author, member = make_member(context.actor.organization)
        name = f"Synthetic void author {index}"
        names.add(name)
        Personnel.objects.create(
            organization=context.actor.organization,
            membership=member,
            center_id=sample.center_id,
            quadrant_id=sample.quadrant_id,
            display_name=name,
            created_by=context.actor.user,
        )
        void_record(sample.event, author, REASON, "other")
    api_client.force_authenticate(context.actor.user)
    api_client.get(URL, {**filters, "page_size": 1})
    api_client.get(URL, {**filters, "page_size": 4})

    with CaptureQueriesContext(connection) as one_queries:
        one = api_client.get(URL, {**filters, "page_size": 1})
    with CaptureQueriesContext(connection) as many_queries:
        many = api_client.get(URL, {**filters, "page_size": 4})

    assert one.status_code == many.status_code == 200
    assert many.json()["count"] == 4
    assert {row["voided_by_name"] for row in many.json()["results"]} == names
    assert len(many_queries) == len(one_queries)
