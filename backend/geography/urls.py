from django.urls import path
from rest_framework.routers import SimpleRouter

from geography.decisions.views import InterventionViewSet
from geography.import_views import QuadrantImportViewSet
from geography.lookup_views import BlockLookupViewSet, QuadrantLookupViewSet
from geography.map_extract_views import MapExtractViewSet
from geography.map_tiles import MapTilesView, VersionedMapTilesView
from geography.map_view_views import MapViewViewSet
from geography.release_point_views import ReleasePointViewSet
from geography.views import BlockViewSet, QuadrantViewSet, SamplingPointViewSet

router = SimpleRouter()
router.register("map-extracts", MapExtractViewSet, basename="map-extract")
router.register("map-views", MapViewViewSet, basename="map-view")
router.register("quadrants", QuadrantViewSet, basename="quadrant")
router.register("quadrant-imports", QuadrantImportViewSet, basename="quadrant-import")
router.register("lookups/quadrants", QuadrantLookupViewSet, basename="quadrant-lookup")
router.register("lookups/blocks", BlockLookupViewSet, basename="block-lookup")
router.register("blocks", BlockViewSet, basename="block")
router.register("sampling-points", SamplingPointViewSet, basename="sampling-point")
router.register("release-points", ReleasePointViewSet, basename="release-point")
router.register(
    "third-party-interventions", InterventionViewSet, basename="third-party-intervention"
)
urlpatterns = [
    path("map-tiles/<str:name>.pmtiles", MapTilesView.as_view(), name="map-tiles"),
    path(
        "map-tiles/<slug:code>/<int:version>.pmtiles",
        VersionedMapTilesView.as_view(),
        name="map-tiles-version",
    ),
    *router.urls,
]
