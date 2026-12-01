"""The prevalence drill-down preserves its cohort and independent list authority."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.exceptions import FieldValidationError
from lab.samples.serializers import SampleQuerySerializer
from tests.test_lab_samples_b_21 import (
    collect,
    result_values,
    sample_command,
)
from tests.test_lab_samples_b_21 import (
    samples_context as samples_context,
)

URL = "/api/v1/wolbachia-samples/"
FILTERS = {
    "dashboard": "prevalence",
    "date_from": "2026-02-04",
    "date_to": "2026-02-04",
}


@pytest.mark.parametrize(
    ("values", "field", "code"),
    [
        ({"date_from": "2026-02-04"}, "dashboard", "required"),
        ({"result_status": "valid"}, "dashboard", "required"),
        ({"dashboard": "prevalence"}, "date_from", "required"),
        ({**FILTERS, "date_to": "2026-02-03"}, "date_from", "after_date_to"),
        ({**FILTERS, "date_to": "2027-02-05"}, "date_to", "range_too_long"),
        (
            {**FILTERS, "date_from": "9999-12-31", "date_to": "9999-12-31"},
            "date_to",
            "out_of_range",
        ),
    ],
)
def test_cohort_filters_require_the_explicit_bounded_dashboard_context(values, field, code):
    query = SampleQuerySerializer(data=values)

    with pytest.raises(FieldValidationError) as failure:
        query.is_valid(raise_exception=True)
    assert failure.value.fields == {field: [{"code": code, "params": {}}]}


@pytest.mark.django_db
def test_prevalence_list_facets_keep_valid_population_and_bounded_queries(
    samples_context, api_client
):
    context = samples_context
    profile = context.field.profile
    profile.permission_codes.append("analytics.wolbachia.read")
    profile.save(update_fields=["permission_codes"])
    for code, status, result in (
        ("P122-POSITIVE", "valid", "positive"),
        ("P122-NEGATIVE", "valid", "negative"),
        ("P122-INVALID", "invalid", None),
    ):
        sample, _ = collect(context, code=code)
        sample_command(context, sample, "receive")
        sample_command(context, sample, "results", **result_values(context, status, result))
    collect(context, code="P122-UNRECEIVED")
    api_client.force_authenticate(context.actor.user)
    api_client.get(URL, {**FILTERS, "page_size": 1})
    api_client.get(URL, {**FILTERS, "page_size": 4})

    with CaptureQueriesContext(connection) as one_queries:
        one = api_client.get(URL, {**FILTERS, "page_size": 1})
    with CaptureQueriesContext(connection) as many_queries:
        many = api_client.get(URL, {**FILTERS, "page_size": 4})

    assert one.status_code == many.status_code == 200
    assert many.json()["count"] == 4
    assert len(many_queries) == len(one_queries)
    assert len(many_queries) <= 20
    for status, expected in (
        ("valid", {"P122-POSITIVE", "P122-NEGATIVE"}),
        ("positive", {"P122-POSITIVE"}),
        ("invalid", {"P122-INVALID"}),
        ("unreceived", {"P122-UNRECEIVED"}),
    ):
        response = api_client.get(URL, {**FILTERS, "result_status": status})
        assert response.status_code == 200
        assert {row["code"] for row in response.json()["results"]} == expected
    assert (
        api_client.get(URL, {**FILTERS, "date_from": "2026-02-05", "date_to": "2026-02-05"}).json()[
            "count"
        ]
        == 0
    )
    profile.permission_codes.remove("analytics.wolbachia.read")
    profile.save(update_fields=["permission_codes"])
    assert api_client.get(URL, FILTERS).status_code == 403
