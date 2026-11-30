"""Motorcycle-use facts, their database backstops and lifecycle savepoint wiring (#389)."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from django.db import DatabaseError, IntegrityError, connection, transaction

from core.exceptions import ImmutableRecordError, PhysicalDeleteForbiddenError
from shifts.models import MotorcycleCheck, Shift, ShiftMotorcycleUse
from tests.factories import FieldEventFactory, MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.shift_support import close_event, make_check_items, open_event
from tests.sync_support import make_phone

pytestmark = pytest.mark.django_db
AT = datetime(2026, 11, 30, 18, tzinfo=UTC)
END_FIELDS = ["ended_event", "ended_at_device", "end_km"]


@pytest.fixture
def make_member(make_member):
    return lambda *args, **kwargs: grant_fleet_scope(make_member(*args, **kwargs))


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setattr("django.utils.timezone.now", lambda: AT)


def use_values(shift, **overrides):
    return {
        "organization_id": shift.organization_id,
        "created_by_id": shift.created_by_id,
        "shift": shift,
        "motorcycle": shift.motorcycle,
        "sequence": 1,
        "started_event": shift.opened_event,
        "started_at_device": shift.opened_at_device,
        "start_km": shift.odometer_open_km,
        "reason_code": "",
        "note": shift.open_note,
        **overrides,
    }


def change_event(shift):
    return FieldEventFactory(
        organization=shift.organization,
        created_by=shift.courier,
        device=shift.device,
        shift_id=shift.pk,
        type="shift.motorcycle_change",
        device_time=shift.opened_at_device + timedelta(minutes=30),
    )


def end_use(use, source):
    use.ended_event = source
    use.ended_at_device = source.device_time
    use.end_km = use.start_km + 10
    use.save(update_fields=END_FIELDS)


def second_use(shift):
    source = change_event(shift)
    end_use(shift.motorcycle_uses.get(), source)
    return ShiftMotorcycleUse.objects.create(
        **use_values(
            shift,
            motorcycle=MotorcycleFactory(organization=shift.organization),
            sequence=2,
            started_event=source,
            started_at_device=source.device_time,
            start_km=5_000,
            reason_code="flat_tire",
        )
    )


@pytest.mark.parametrize("path", ["save", "update", "bulk_update", "upsert"])
def test_orm_cannot_rewrite_motorcycle_use_start_facts(org_a, path):
    use = ShiftFactory(organization=org_a).motorcycle_uses.get()
    use.start_km += 1
    writes = {
        "save": lambda: use.save(update_fields=["start_km"]),
        "update": lambda: ShiftMotorcycleUse.objects.filter(pk=use.pk).update(
            start_km=use.start_km
        ),
        "bulk_update": lambda: ShiftMotorcycleUse.objects.bulk_update([use], ["start_km"]),
        "upsert": lambda: ShiftMotorcycleUse.objects.bulk_create(
            [use], update_conflicts=True, update_fields=["start_km"], unique_fields=["id"]
        ),
    }

    with pytest.raises(ImmutableRecordError):
        writes[path]()


def test_orm_forbids_deleting_use_facts_through_instance_or_queryset(org_a):
    use = ShiftFactory(organization=org_a).motorcycle_uses.get()

    with pytest.raises(PhysicalDeleteForbiddenError):
        use.delete()
    with pytest.raises(PhysicalDeleteForbiddenError):
        ShiftMotorcycleUse.objects.filter(pk=use.pk).delete()


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE shifts_shiftmotorcycleuse SET start_km=start_km+1 WHERE id=%s",
        "UPDATE shifts_shiftmotorcycleuse SET note='rewritten' WHERE id=%s",
        "UPDATE shifts_shiftmotorcycleuse SET end_km=start_km+1 WHERE id=%s",
        "DELETE FROM shifts_shiftmotorcycleuse WHERE id=%s",
    ],
)
def test_database_refuses_rewriting_or_incompletely_ending_open_use(org_a, sql):
    use = ShiftFactory(organization=org_a).motorcycle_uses.get()

    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(sql, [use.pk])

    assert ShiftMotorcycleUse.objects.get(pk=use.pk).ended_event_id is None


def test_database_refuses_start_mutation_even_when_end_tuple_is_complete(org_a):
    shift = ShiftFactory(organization=org_a)
    use = shift.motorcycle_uses.get()
    source = change_event(shift)

    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            "UPDATE shifts_shiftmotorcycleuse SET started_at_device=%s, "
            "ended_event_id=%s, ended_at_device=%s, end_km=%s WHERE id=%s",
            [source.device_time, source.pk, source.device_time, use.start_km + 10, use.pk],
        )

    assert ShiftMotorcycleUse.objects.get(pk=use.pk).ended_event_id is None


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE shifts_shiftmotorcycleuse SET end_km=end_km+1 WHERE id=%s",
        "UPDATE shifts_shiftmotorcycleuse SET ended_event_id=NULL, ended_at_device=NULL, "
        "end_km=NULL WHERE id=%s",
        "DELETE FROM shifts_shiftmotorcycleuse WHERE id=%s",
    ],
)
def test_use_can_end_once_but_never_reopen_change_its_end_or_be_deleted(org_a, sql):
    shift = ShiftFactory(organization=org_a)
    use = shift.motorcycle_uses.get()
    source = change_event(shift)
    end_use(use, source)
    retained = ShiftMotorcycleUse.objects.filter(pk=use.pk).values().get()

    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(sql, [use.pk])

    assert ShiftMotorcycleUse.objects.filter(pk=use.pk).values().get() == retained


@pytest.mark.parametrize("conflict", ["sequence", "shift", "motorcycle"])
def test_database_arbitrates_unique_sequence_and_open_use_owners(org_a, conflict):
    shift = ShiftFactory(organization=org_a, is_closed=conflict == "sequence")
    source = FieldEventFactory(organization=org_a, device=shift.device, created_by=shift.courier)
    values = use_values(shift, started_event=source)
    if conflict == "sequence":
        values.update(ended_event=source, ended_at_device=AT, end_km=shift.odometer_close_km)
    elif conflict == "shift":
        values.update(sequence=2, motorcycle=MotorcycleFactory(organization=org_a))
    else:
        another = ShiftFactory(organization=org_a, is_closed=True)
        values.update(shift=another, sequence=2)

    with pytest.raises(IntegrityError), transaction.atomic():
        ShiftMotorcycleUse.objects.bulk_create([ShiftMotorcycleUse(**values)])


def test_database_rejects_partially_ended_use_even_on_insert(org_a):
    shift = ShiftFactory(organization=org_a, is_closed=True)
    source = change_event(shift)
    use = ShiftMotorcycleUse(**use_values(shift, sequence=2, started_event=source, end_km=12_010))

    with pytest.raises(IntegrityError), transaction.atomic():
        ShiftMotorcycleUse.objects.bulk_create([use])


def test_ended_use_releases_motorcycle_while_original_shift_stays_open(org_a):
    original = ShiftFactory(organization=org_a)
    end_use(original.motorcycle_uses.get(), change_event(original))

    replacement = ShiftFactory(organization=org_a, motorcycle=original.motorcycle)

    original.refresh_from_db()
    assert original.status == "open"
    assert original.motorcycle_uses.filter(ended_event__isnull=True).count() == 0
    assert replacement.motorcycle_uses.get().motorcycle_id == original.motorcycle_id


def test_check_item_uniqueness_is_separate_for_legacy_opening_and_each_use(org_a):
    shift = ShiftFactory(organization=org_a)
    first = shift.motorcycle_uses.get()
    current = second_use(shift)
    item = make_check_items(org_a)["tires"]
    values = {"organization": org_a, "shift": shift, "item": item, "result": "ok"}
    for use in (None, first, current):
        MotorcycleCheck.objects.create(**values, use=use)

    for use in (None, first, current):
        with pytest.raises(IntegrityError), transaction.atomic():
            MotorcycleCheck.objects.bulk_create([MotorcycleCheck(**values, use=use)])

    assert shift.checks.count() == 3


@pytest.mark.parametrize("foreign_parent", ["shift", "motorcycle"])
def test_database_refuses_use_linking_another_organization_parent(org_a, org_b, foreign_parent):
    shift = ShiftFactory(organization=org_a, is_closed=True)
    foreign = ShiftFactory(organization=org_b, is_closed=True)
    values = use_values(
        shift, sequence=2, started_event=change_event(shift), reason_code="flat_tire"
    )
    values[foreign_parent] = foreign if foreign_parent == "shift" else foreign.motorcycle

    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:  # noqa: PT012 -- bypass insert and deferred FK validation share rollback.
        ShiftMotorcycleUse.objects.bulk_create([ShiftMotorcycleUse(**values)])
        cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")


@pytest.mark.parametrize("foreign_source", ["started_event", "ended_event"])
def test_database_refuses_use_sources_from_another_organization(org_a, org_b, foreign_source):
    shift = ShiftFactory(organization=org_a, is_closed=True)
    source = FieldEventFactory(organization=org_b)
    values = use_values(
        shift, sequence=2, started_event=change_event(shift), reason_code="flat_tire"
    )
    values[foreign_source] = source
    if foreign_source == "ended_event":
        values.update(ended_at_device=source.device_time, end_km=12_010)

    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:  # noqa: PT012 -- bypass insert and deferred FK validation share rollback.
        ShiftMotorcycleUse.objects.bulk_create([ShiftMotorcycleUse(**values)])
        cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")


@pytest.mark.parametrize("foreign_organization", [False, True])
def test_database_refuses_check_attribution_to_another_shift_use(
    org_a, org_b, foreign_organization
):
    shift = ShiftFactory(organization=org_a)
    another = ShiftFactory(organization=org_b if foreign_organization else org_a)
    item = make_check_items(org_a)["tires"]

    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:  # noqa: PT012 -- bypass insert and deferred FK validation share rollback.
        MotorcycleCheck.objects.bulk_create(
            [
                MotorcycleCheck(
                    organization=org_a,
                    shift=shift,
                    use=another.motorcycle_uses.get(),
                    item=item,
                    result="ok",
                )
            ]
        )
        cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")


def test_open_and_replay_create_exactly_one_first_use_and_keep_opening_checks_unlinked(
    org_a, make_member
):
    phone = make_phone(make_member, org_a)
    motorcycle = MotorcycleFactory(organization=org_a, code="M-389")
    make_check_items(org_a)
    captured = open_event("M-389", payload_note="  retained opening  ")

    first = phone.sync([captured])
    replay = phone.sync([captured])

    assert first.status_code == replay.status_code == 200
    assert first.data["results"] == replay.data["results"]
    shift = Shift.objects.get(pk=captured["shift_id"])
    use = shift.motorcycle_uses.get()
    assert (
        use.motorcycle_id,
        use.sequence,
        use.started_event_id,
        use.started_at_device,
        use.start_km,
        use.reason_code,
        use.note,
    ) == (
        motorcycle.pk,
        1,
        UUID(captured["id"]),
        shift.opened_at_device,
        12_000,
        "",
        "retained opening",
    )
    assert not shift.checks.exclude(use__isnull=True).exists()


def test_reviewed_open_rolls_back_first_use_together_with_shift_and_checks(org_a, make_member):
    phone = make_phone(make_member, org_a)
    MotorcycleFactory(organization=org_a, code="M-389")
    make_check_items(org_a)
    captured = open_event("M-389", payload_checks=[{"item": "tires", "result": "severe"}])

    response = phone.sync([captured])

    assert response.status_code == 200, response.data
    assert response.data["results"][0]["code"] == "severe_check"
    assert not Shift.objects.exists()
    assert not ShiftMotorcycleUse.objects.exists()
    assert not MotorcycleCheck.objects.exists()


@pytest.mark.parametrize("odometer", [5_050, 4_999])
def test_close_uses_current_motorcycle_start_and_rolls_back_reviewed_end(
    org_a, make_member, odometer
):
    phone = make_phone(make_member, org_a)
    MotorcycleFactory(organization=org_a, code="M-389")
    make_check_items(org_a)
    captured = open_event("M-389", device_time=(AT - timedelta(hours=2)).isoformat())
    assert phone.sync([captured]).data["results"][0]["status"] == "accepted"
    shift = Shift.objects.get(pk=captured["shift_id"])
    first = shift.motorcycle_uses.get()
    current = second_use(shift)
    retained_first = ShiftMotorcycleUse.objects.filter(pk=first.pk).values().get()
    closing = close_event(shift.pk, odometer, device_time=AT.isoformat())

    response = phone.sync([closing])

    assert response.status_code == 200, response.data
    result = response.data["results"][0]
    shift.refresh_from_db()
    current.refresh_from_db()
    assert shift.motorcycle_id == first.motorcycle_id
    assert shift.odometer_open_km == first.start_km
    assert ShiftMotorcycleUse.objects.filter(pk=first.pk).values().get() == retained_first
    if odometer >= current.start_km:
        assert result["status"] == "accepted"
        assert shift.status == "closed"
        assert (current.ended_event_id, current.ended_at_device, current.end_km) == (
            UUID(closing["id"]),
            AT,
            odometer,
        )
    else:
        assert result["code"] == "odometer_decreased"
        assert result["params"] == {"previous_km": current.start_km, "odometer_km": odometer}
        assert shift.status == "open"
        assert current.ended_event_id is current.ended_at_device is current.end_km is None
