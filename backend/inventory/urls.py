from rest_framework.routers import SimpleRouter

from inventory.allocations.urls import urlpatterns as allocation_patterns
from inventory.scan_views import LocationCountViewSet, PutawayViewSet
from inventory.transfers.urls import urlpatterns as transfer_patterns
from inventory.views import LocationViewSet, LotViewSet, SupplyTypeViewSet

router = SimpleRouter()
router.register("supply-types", SupplyTypeViewSet, basename="supply-type")
router.register("locations", LocationViewSet, basename="location")
router.register("lots", LotViewSet, basename="lot")
router.register("inventory/putaway", PutawayViewSet, basename="putaway")
router.register("inventory/location-counts", LocationCountViewSet, basename="location-count")

urlpatterns = [*router.urls, *transfer_patterns, *allocation_patterns]
