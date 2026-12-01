from rest_framework.routers import SimpleRouter

from rules.band_views import EntomologyBandVersionViewSet
from rules.views import (
    KEY_REGEX,
    RuleParameterVersionViewSet,
    RuleParameterViewSet,
    RulesSnapshotViewSet,
)

router = SimpleRouter()
router.register(
    "entomology-band-versions", EntomologyBandVersionViewSet, basename="entomology-band-version"
)
router.register("field/rules", RulesSnapshotViewSet, basename="field-rules")
router.register("rule-parameters", RuleParameterViewSet, basename="rule-parameter")
# Nested by hand (a regex prefix) instead of adding drf-nested-routers as a dependency.
router.register(
    rf"rule-parameters/(?P<parameter_key>{KEY_REGEX})/versions",
    RuleParameterVersionViewSet,
    basename="rule-parameter-version",
)

urlpatterns = router.urls
