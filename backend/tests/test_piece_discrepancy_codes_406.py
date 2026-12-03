"""Short human codes of pieces (P-0001) and supply discrepancies (SD-0001): allocation per
organization, race, backfill and the stock read/search (#406)."""

import threading

import pytest
from django.db import OperationalError, connection, transaction
from rest_framework.test import APIClient

from inventory.models import Piece
from organizations.code_backfill import BackfillTarget, backfill_codes
from organizations.codes import PIECE_CODE, SUPPLY_DISCREPANCY_CODE, allocate_code, allocate_codes
from organizations.models import CodeCounter, Organization
from tests.inventory_support import inventory_context

PIECE_KIND = {"identity_kind": "piece", "quantity": "3"}


@pytest.mark.django_db
def test_admitted_pieces_get_sequential_codes_per_organization(org_a, org_b, make_member):
    first = inventory_context(org_a, make_member, **PIECE_KIND)
    other = inventory_context(org_b, make_member, **PIECE_KIND)
    codes = list(
        Piece.objects.filter(lot=first.lot).order_by("code").values_list("code", flat=True)
    )
    assert codes == ["P-0001", "P-0002", "P-0003"]
    assert sorted(Piece.objects.filter(lot=other.lot).values_list("code", flat=True)) == codes


@pytest.mark.django_db
def test_stock_read_shows_the_piece_code_and_searches_its_prefix(org_a, org_b, make_member):
    context = inventory_context(org_a, make_member, **PIECE_KIND)
    inventory_context(org_b, make_member, **PIECE_KIND)
    client = APIClient()
    client.force_login(context.actor.user)
    url = f"/api/v1/locations/{context.location.pk}/stock/"
    rows = client.get(url, {"ordering": "piece__code"}).data["results"]
    assert [row["piece_code"] for row in rows] == ["P-0001", "P-0002", "P-0003"]
    found = client.get(url, {"piece_code": "p-0002"}).data["results"]
    assert [row["piece_code"] for row in found] == ["P-0002"]
    assert client.get(url, {"piece_code": "P-9"}).data["results"] == []


@pytest.mark.django_db
def test_backfill_numbers_existing_pieces_by_creation_and_continues_the_counter(org_a, make_member):
    context = inventory_context(org_a, make_member, **PIECE_KIND)
    with connection.cursor() as cursor:
        cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")
        cursor.execute("ALTER TABLE inventory_piece DISABLE TRIGGER inventory_piece_guard")
        cursor.execute("ALTER TABLE inventory_piece DROP CONSTRAINT piece_code")
        cursor.execute("UPDATE inventory_piece SET code = ''")
        cursor.execute("DELETE FROM organizations_codecounter")
        cursor.execute("ALTER TABLE inventory_piece ENABLE TRIGGER inventory_piece_guard")
    with connection.schema_editor() as editor:
        backfill_codes(
            editor, BackfillTarget("inventory_piece", "inventory_piece_guard", PIECE_CODE)
        )
    codes = sorted(Piece.objects.filter(lot=context.lot).values_list("code", flat=True))
    assert codes == ["P-0001", "P-0002", "P-0003"]
    with transaction.atomic():
        assert allocate_code(org_a, PIECE_CODE) == "P-0004"


@pytest.mark.django_db
def test_backfill_keeps_unique_full_width_codes_across_the_9999_boundary(org_a, make_member):
    """`lpad(..., 4)` used to truncate 10000 to `1000`; numbers past 9999 must keep every digit."""
    context = inventory_context(org_a, make_member, **PIECE_KIND)
    with connection.cursor() as cursor:
        cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")
        cursor.execute("ALTER TABLE inventory_piece DISABLE TRIGGER inventory_piece_guard")
        cursor.execute("ALTER TABLE inventory_piece DROP CONSTRAINT piece_code")
        cursor.execute(
            """
            INSERT INTO inventory_piece (id, created_at, organization_id, created_by_id,
                                         lot_id, admission_id, code)
            SELECT gen_random_uuid(), p.created_at + n * interval '1 second', p.organization_id,
                   p.created_by_id, p.lot_id, p.admission_id, ''
            FROM (SELECT * FROM inventory_piece LIMIT 1) AS p, generate_series(1, 9998) AS n
            """
        )
        cursor.execute("UPDATE inventory_piece SET code = ''")
        cursor.execute("DELETE FROM organizations_codecounter")
        cursor.execute("ALTER TABLE inventory_piece ENABLE TRIGGER inventory_piece_guard")
    with connection.schema_editor() as editor:
        backfill_codes(
            editor, BackfillTarget("inventory_piece", "inventory_piece_guard", PIECE_CODE)
        )
    codes = list(Piece.objects.filter(lot=context.lot).values_list("code", flat=True))
    assert len(codes) == len(set(codes)) == 10001
    assert {"P-1000", "P-9999", "P-10000", "P-10001"} <= set(codes)
    with transaction.atomic():
        assert allocate_code(org_a, PIECE_CODE) == "P-10002"


@pytest.mark.django_db
def test_allocator_widens_past_9999_without_truncating(org_a):
    CodeCounter.objects.create(organization=org_a, kind=PIECE_CODE.kind, last_number=9998)
    with transaction.atomic():
        assert allocate_codes(org_a, PIECE_CODE, 3) == ["P-9999", "P-10000", "P-10001"]
        assert allocate_code(org_a, PIECE_CODE) == "P-10002"


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("code_kind", [PIECE_CODE, SUPPLY_DISCREPANCY_CODE])
def test_concurrent_writers_never_share_a_code_and_leave_no_gap(
    org_a: Organization, code_kind
) -> None:
    writers = 5
    barrier = threading.Barrier(writers)
    codes: list[str] = []
    guard = threading.Lock()

    def writer() -> None:
        try:
            barrier.wait(timeout=15)
            while True:
                try:
                    with transaction.atomic():
                        code = allocate_code(org_a, code_kind)
                    break
                except OperationalError:
                    continue  # the sync pipeline answers 429; the phone retries
            with guard:
                codes.append(code)
        finally:
            connection.close()

    threads = [threading.Thread(target=writer) for _ in range(writers)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=60)
    assert not any(thread.is_alive() for thread in threads)
    prefix = code_kind.prefix
    assert sorted(codes) == [f"{prefix}-{number:04d}" for number in range(1, writers + 1)]
    assert CodeCounter.objects.get(organization=org_a, kind=code_kind.kind).last_number == writers
