"""Sample status and observed supply versions bound genuine capture candidates."""

from dataclasses import replace
from datetime import timedelta

import pytest

from accounts.models import Device
from field_sync.producers import ProducerContext
from inventory.masters import MasterChange, deactivate_supply_type
from lab.samples.capture_sources import capture_sources
from organizations.models import all_scope
from organizations.scope import EffectiveScope
from tests.inventory_support import AT, inventory_context
from tests.releases_support import accept_release, grant_release_codes, release_setup
from tests.test_lab_samples_b_21 import collect, sample_command
from tests.test_lab_samples_b_21 import samples_context as sample_context_fixture

samples_context = sample_context_fixture


def producer(actor, now):
    return ProducerContext(
        actor.organization,
        actor.user,
        EffectiveScope(
            ((frozenset({"field.bootstrap", "field_event.sync", "sample.collect"}), all_scope()),)
        ),
        now,
        "field.bootstrap",
    )


def release_ids(ctx):
    sources, _boundaries = capture_sources(ctx)
    return {row["id"] for row in sources if row["kind"] == "release"}


@pytest.mark.django_db(transaction=True)
def test_release_candidate_tracks_real_pending_samples_across_old_and_current_windows(
    samples_context, make_member, monkeypatch, settings, tmp_path
):
    context = samples_context
    released_context = release_setup(
        context.actor.organization, make_member, monkeypatch, settings, tmp_path
    )
    released = accept_release(released_context)
    grant_release_codes(released_context.people.subject, ("sample.collect",))
    context.clock["now"] = released_context.clock["now"] + timedelta(minutes=1)
    monkeypatch.setattr("django.utils.timezone.now", lambda: context.clock["now"])
    context.field.batch = replace(
        context.field.batch,
        user=released_context.phone.user,
        device=Device.objects.get(pk=released_context.phone.device_id),
        sent_at=context.clock["now"],
        received_at=context.clock["now"],
    )
    reference = {"kind": "release", "id": str(released.pk)}
    received, _capture = collect(context, code="RECEIVED-RELEASE-360", source_ref=reference)
    sample_command(context, received, "receive")
    assert str(released.pk) not in release_ids(
        producer(released_context.courier_actor, context.clock["now"])
    )

    pending, _capture = collect(context, code="PENDING-RELEASE-360", source_ref=reference)
    context.clock["now"] += timedelta(days=28)
    ctx = producer(released_context.courier_actor, context.clock["now"])
    assert str(released.pk) in release_ids(ctx)
    sample_command(context, pending, "receive")
    assert str(released.pk) not in release_ids(ctx)


@pytest.mark.django_db
def test_future_supply_deactivation_does_not_hide_observed_live_lot(
    org_a, make_member, monkeypatch
):
    clock = {"now": AT}
    monkeypatch.setattr("django.utils.timezone.now", lambda: clock["now"])
    context = inventory_context(org_a, make_member)
    ctx = producer(context.actor, clock["now"])
    clock["now"] += timedelta(hours=1)
    deactivate_supply_type(
        MasterChange(context.actor, {}, context.supply.pk, context.supply_version.revision)
    )

    observed, _boundaries = capture_sources(ctx)
    assert str(context.lot.pk) in {row["id"] for row in observed if row["kind"] == "lot"}
    deactivated, _boundaries = capture_sources(replace(ctx, now=clock["now"]))
    assert str(context.lot.pk) not in {row["id"] for row in deactivated if row["kind"] == "lot"}
