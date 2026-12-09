"""W57 exports never bypass effective sources, blind QA or current disclosure authority."""

import pytest
from django.db import connection

from accounts.personnel_services import update_personnel
from lab.independent_qa.selectors import eligibility_reason
from lab.models import LabNumericDisclosure
from lab.permissions import RECOUNT_CREATE
from organizations.models import all_scope
from privacy.models import DataTransferRevocation, ExportLog
from privacy.permissions import EXPORT_RUN
from privacy.serializers import ExportQuerySerializer
from tests.export_support import (
    counted_bag,
    decoded_export,
    export_client,
    export_context,
    export_query,
    legacy_unapplied_reading,
    protected_rfc,
    transfer_grant,
    void_count,
    void_reading,
)
from tests.lab_support import actor_with_codes, capture_bag, unresolved_recount_count
from tests.test_rfc_crypto import SYNTHETIC_RFC


def test_include_voided_is_an_explicit_validated_export_option():
    defaults = ExportQuerySerializer(data=export_query("readings"))
    requested = ExportQuerySerializer(data=export_query("readings", include_voided=True))
    invalid = ExportQuerySerializer(data=export_query("readings", include_voided="silently"))

    assert defaults.is_valid(), defaults.errors
    assert defaults.validated_data["include_voided"] is False
    assert requested.is_valid(), requested.errors
    assert requested.validated_data["include_voided"] is True
    assert not invalid.is_valid()


@pytest.mark.django_db
def test_effective_export_source_keeps_an_accepted_review_receipt(org_a, make_member):
    from field_sync.models import FieldEvent
    from reviews.actions import ReviewDecisionRequest, decide_review
    from reviews.effect_receipts import effective_effects
    from tests.review_support import reviewed_open, reviewer

    _phone, _motorcycle, item, _capture = reviewed_open(org_a, make_member)
    decide_review(
        reviewer(org_a, make_member),
        item.pk,
        ReviewDecisionRequest("accept", 0, "Verified original technical capture"),
    )
    item.field_event.refresh_from_db()

    assert item.field_event.status == "in_review"
    sources = FieldEvent.objects.filter(pk=item.field_event_id)
    assert effective_effects(sources).exists()
    assert effective_effects(sources, include_voided=True).exists()


@pytest.mark.django_db
@pytest.mark.parametrize("file_format", ["csv", "xlsx"])
def test_reading_exports_hide_voided_and_unapplied_sources_unless_void_is_explicit(
    monkeypatch, file_format
):
    context = export_context(monkeypatch)
    active = capture_bag(context, "EXPORT-ACTIVE")
    pending = legacy_unapplied_reading(context, active.reading)
    voided = capture_bag(context, "EXPORT-VOIDED", new_source=True)
    void_reading(context, voided)
    client = export_client(context.actor)

    header, rows = decoded_export(
        client.get("/api/v1/export/", export_query("readings", file_format))
    )
    assert "voided" not in header
    assert {row["id"] for row in rows} == {str(active.reading_id)}
    header, rows = decoded_export(
        client.get("/api/v1/export/", export_query("readings", file_format, include_voided=True))
    )

    by_id = {row["id"]: row for row in rows}
    assert "voided" in header
    assert set(by_id) == {str(active.reading_id), str(voided.reading_id)}
    assert str(pending.pk) not in by_id
    assert by_id[str(voided.reading_id)]["voided"] in {"True", "1"}


@pytest.mark.django_db
@pytest.mark.parametrize("file_format", ["csv", "xlsx"])
def test_lab_exports_keep_blind_counts_hidden_even_when_voids_are_requested(
    monkeypatch, make_member, file_format
):
    context = export_context(monkeypatch)
    _active_bag, active = counted_bag(context, "EXPORT-LAB-ACTIVE")
    _voided_bag, voided = counted_bag(context, "EXPORT-LAB-VOIDED")
    void_count(context, voided)
    original = context.actor
    context.actor = actor_with_codes(context, make_member, ("bag.receive", "egg_count.create"))
    # #431: blind QA hides from the drawn user only, but an export never publishes a count whose
    # independent recount is still open to a reader who may be drawn for it.
    hidden = unresolved_recount_count(context, "EXPORT-LAB-HIDDEN")
    context.actor = original
    client = export_client(original)

    header, rows = decoded_export(
        client.get("/api/v1/export/", export_query("lab_results", file_format))
    )
    assert "voided" not in header
    assert {row["id"] for row in rows} == {str(active.pk)}
    header, rows = decoded_export(
        client.get("/api/v1/export/", export_query("lab_results", file_format, include_voided=True))
    )

    by_id = {row["id"]: row for row in rows}
    assert "voided" in header
    assert set(by_id) == {str(active.pk), str(voided.pk)}
    assert str(hidden.pk) not in by_id
    assert by_id[str(voided.pk)]["voided"] in {"True", "1"}
    assert not LabNumericDisclosure.objects.filter(count=hidden, created_by=original.user).exists()


@pytest.mark.django_db
def test_export_exposure_is_durable_before_a_later_recount_permission(monkeypatch, make_member):
    context = export_context(monkeypatch)
    _bag, count = counted_bag(context, "EXPORT-EXPOSURE", has_eggs=False)
    exporter = actor_with_codes(context, make_member, (EXPORT_RUN,))
    client = export_client(exporter)

    _header, rows = decoded_export(client.get("/api/v1/export/", export_query("lab_results")))

    assert {row["id"] for row in rows} == {str(count.pk)}
    assert (
        LabNumericDisclosure.objects.get(count=count, created_by=exporter.user).surface == "result"
    )
    profile = exporter.user.memberships.get(organization=exporter.organization).profiles.get()
    profile.permission_codes.append(RECOUNT_CREATE)
    profile.save(update_fields=["permission_codes"])
    assert eligibility_reason(exporter, count.recount_request, "second") == "lab_recount_disclosed"


@pytest.mark.django_db
def test_export_does_not_expand_organization_or_paired_scope_or_missing_action(
    monkeypatch, make_member, org_b
):
    context = export_context(monkeypatch)
    capture_bag(context, "EXPORT-PRIVATE")
    denied = actor_with_codes(context, make_member, ())
    assert export_client(denied).get("/api/v1/export/", export_query("readings")).status_code == 403
    foreign = make_member(org_b, (EXPORT_RUN,))
    foreign[1].scope = all_scope()
    foreign[1].save(update_fields=["scope"])
    profile = foreign[1].profiles.get()
    profile.scope = all_scope()
    profile.save(update_fields=["scope"])
    client = export_client(type(context.actor)(foreign[0], org_b))
    assert decoded_export(client.get("/api/v1/export/", export_query("readings")))[1] == []
    exporter = actor_with_codes(context, make_member, (EXPORT_RUN,))
    member = exporter.user.memberships.get(organization=exporter.organization)
    member.scope = {"centers": {"mode": "none", "ids": []}, "quadrants": {"mode": "all", "ids": []}}
    member.save(update_fields=["scope"])
    assert (
        decoded_export(export_client(exporter).get("/api/v1/export/", export_query("readings")))[1]
        == []
    )


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("changed", ["scope", "blind", "count_void", "grant", "rfc"])
def test_export_rechecks_changes_during_kms_without_decrypting_under_sql_locks(
    monkeypatch, make_member, settings, changed
):
    context = export_context(monkeypatch)
    if changed == "blind":
        # #431: gaining `recount.create` hides only a count whose recount is still open.
        count = unresolved_recount_count(context, "EXPORT-RECHECK")
    else:
        _bag, count = counted_bag(context, "EXPORT-RECHECK")
    person, kms = protected_rfc(context, monkeypatch, settings)
    grant = transfer_grant(context)
    exporter = actor_with_codes(context, make_member, (EXPORT_RUN,))
    # The row's author is the protected person; the exporting actor has no prior exposure.
    original_decrypt = kms.decrypt

    def change_during_decrypt(**values):
        assert connection.in_atomic_block is False, "KMS must never run under export SQL locks"
        result = original_decrypt(**values)
        if changed == "scope":
            profile = exporter.user.memberships.get(
                organization=exporter.organization
            ).profiles.get()
            profile.scope = {
                "centers": {"mode": "none", "ids": []},
                "quadrants": {"mode": "all", "ids": []},
            }
            profile.save(update_fields=["scope"])
        elif changed == "blind":
            profile = exporter.user.memberships.get(
                organization=exporter.organization
            ).profiles.get()
            profile.permission_codes.append(RECOUNT_CREATE)
            profile.save(update_fields=["permission_codes"])
        elif changed == "count_void":
            void_count(context, count)
        elif changed == "grant":
            DataTransferRevocation.objects.create(
                organization=exporter.organization,
                created_by=exporter.user,
                authorization=grant,
                reason="Synthetic withdrawal during export",
            )
        else:
            context.field.profile.permission_codes.append("user.update")
            context.field.profile.save(update_fields=["permission_codes"])
            update_personnel(
                context.actor,
                person.membership.user_id,
                {"expected_revision": person.revision, "rfc": "TEST000102AA0"},
            )
        return result

    monkeypatch.setattr(kms, "decrypt", change_during_decrypt)
    client = export_client(exporter)
    response = client.get(
        "/api/v1/export/",
        export_query(
            "lab_results", recipient_institution="Synthetic recipient", purpose="uieb_shipment"
        ),
    )
    _header, rows = decoded_export(response)

    if changed in {"scope", "blind", "count_void"}:
        assert rows == []
        assert not LabNumericDisclosure.objects.filter(
            count=count, created_by=exporter.user
        ).exists()
    else:
        assert len(rows) == 1
        assert rows[0]["operator_rfc"] == ""
        assert rows[0]["note"] == "rfc_not_authorized"
        assert SYNTHETIC_RFC.encode() not in response.content
    assert (
        ExportLog.objects.filter(
            organization=exporter.organization, created_by=exporter.user
        ).count()
        == 1
    )


@pytest.mark.django_db(transaction=True)
def test_reading_void_during_kms_is_rechecked_before_export_publication(monkeypatch, settings):
    context = export_context(monkeypatch)
    bag = capture_bag(context, "EXPORT-READING-RECHECK")
    _person, kms = protected_rfc(context, monkeypatch, settings)
    transfer_grant(context)
    original_decrypt = kms.decrypt

    def void_during_decrypt(**values):
        assert not connection.in_atomic_block
        result = original_decrypt(**values)
        void_reading(context, bag)
        return result

    monkeypatch.setattr(kms, "decrypt", void_during_decrypt)
    query = export_query(
        "readings", recipient_institution="Synthetic recipient", purpose="uieb_shipment"
    )
    assert decoded_export(export_client(context.actor).get("/api/v1/export/", query))[1] == []
