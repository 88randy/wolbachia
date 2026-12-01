"""Exercise the actual legacy schema, catalog data seed, backfill and trigger restoration."""

from functools import partial

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.utils import timezone

from catalogs.models import Catalog, CatalogItem
from tests.factories import (
    CatalogFactory,
    CatalogItemFactory,
    FieldEventFactory,
    OrganizationFactory,
    RuleParameterFactory,
    RuleParameterVersionFactory,
    UserFactory,
    WidgetFactory,
)


@pytest.mark.django_db(transaction=True)
def test_legacy_voids_are_backfilled_and_guard_triggers_are_enabled():
    organization = OrganizationFactory()
    another = OrganizationFactory()
    author = UserFactory()
    legacy = [
        factory(
            organization=organization,
            voided_at=timezone.now(),
            voided_by=author,
            void_reason="legacy text stays",
            void_reason_code="other",
        )
        for factory in (
            FieldEventFactory,
            partial(
                RuleParameterVersionFactory,
                parameter=RuleParameterFactory(organization=organization),
            ),
            WidgetFactory,
        )
    ]
    intact = WidgetFactory(organization=organization)
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    previous = [
        ("catalogs", "0002_item_input_validation"),
        ("field_sync", "0002_clock_skew_bigint"),
        ("rules", "0002_version_void_and_guard"),
        ("testapp", "0002_widget_code"),
    ]
    try:
        executor.migrate(previous)
        # These rows now exist without the code column, as before issue #80.
        executor = MigrationExecutor(connection)
        executor.migrate(latest)
        for record in legacy:
            record.refresh_from_db()
            assert (record.void_reason_code, record.void_reason) == ("other", "legacy text stays")
        intact.refresh_from_db()
        assert (intact.void_reason_code, intact.void_reason, intact.voided_at) == ("", "", None)
        assert (
            Catalog.objects.filter(
                organization_id__in=[organization.pk, another.pk], slug="void-reason"
            ).count()
            == 2
        )
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT tgname, tgenabled FROM pg_trigger WHERE tgname IN (%s, %s)",
                ["field_sync_fieldevent_guard", "rules_ruleparameterversion_guard"],
            )
            assert dict(cursor.fetchall()) == {
                "field_sync_fieldevent_guard": "O",
                "rules_ruleparameterversion_guard": "O",
            }
    finally:
        MigrationExecutor(connection).migrate(latest)


@pytest.mark.django_db(transaction=True)
def test_motorcycle_change_reasons_backfill_all_orgs_without_overwriting_or_deleting():
    """Keep catalog migrations in their registered complete-module CI owner."""
    previous = [("catalogs", "0006_catalog_revision_and_item_deactivation")]
    target = [("catalogs", "0007_motorcycle_change_reason_catalog")]
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    try:
        executor.migrate(previous)
        first, second = OrganizationFactory.create_batch(2)
        configured = CatalogFactory(
            organization=first,
            slug="motorcycle-change-reason",
            label_es="Motivos editados",
            revision=7,
        )
        retained = CatalogItemFactory(
            catalog=configured,
            code="breakdown",
            label_es="Avería editada",
            sort=90,
            is_active=False,
        )
        MigrationExecutor(connection).migrate(target)
        for organization in (first, second):
            catalog = Catalog.objects.get(
                organization=organization, slug="motorcycle-change-reason"
            )
            assert set(catalog.items.values_list("code", flat=True)) == {
                "breakdown",
                "flat_tire",
                "other",
            }
            other = catalog.items.get(code="other")
            assert catalog.is_open
            assert other.is_other
            assert other.is_active
            assert not catalog.items.exclude(organization=organization).exists()
        configured.refresh_from_db()
        retained.refresh_from_db()
        assert (configured.label_es, configured.revision) == ("Motivos editados", 9)
        assert (retained.label_es, retained.sort, retained.is_active) == (
            "Avería editada",
            90,
            False,
        )
        before = set(
            CatalogItem.objects.filter(catalog__slug="motorcycle-change-reason").values_list(
                "pk", flat=True
            )
        )
        MigrationExecutor(connection).migrate(previous)
        assert set(CatalogItem.objects.filter(pk__in=before).values_list("pk", flat=True)) == before
        MigrationExecutor(connection).migrate(target)
        assert (
            set(
                CatalogItem.objects.filter(catalog__slug="motorcycle-change-reason").values_list(
                    "pk", flat=True
                )
            )
            == before
        )
        configured.refresh_from_db()
        assert configured.revision == 9
    finally:
        MigrationExecutor(connection).migrate(latest)
