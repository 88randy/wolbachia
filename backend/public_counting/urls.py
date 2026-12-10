"""Routes of public egg counting, mounted under `/api/v1/` by `config.urls`."""

from django.urls import path
from rest_framework.routers import SimpleRouter

from public_counting.views import (
    ContributePageView,
    ContributeSubmissionView,
    ContributeUploadView,
    ContributionLicenceViewSet,
    ContributionLinkViewSet,
    PublicCountingSettingsViewSet,
    PublicSubmissionViewSet,
)

router = SimpleRouter()
router.register(
    "public-counting/licences", ContributionLicenceViewSet, basename="contribution-licence"
)
router.register("public-counting/links", ContributionLinkViewSet, basename="contribution-link")
router.register(
    "public-counting/submissions", PublicSubmissionViewSet, basename="public-submission"
)

urlpatterns = [
    path(
        "public-counting/settings/",
        PublicCountingSettingsViewSet.as_view({"get": "retrieve_settings", "put": "replace"}),
        name="public-counting-settings",
    ),
    path("contribute/<slug:org_slug>/", ContributePageView.as_view(), name="contribute-page"),
    path(
        "contribute/<slug:org_slug>/uploads/",
        ContributeUploadView.as_view(),
        name="contribute-upload",
    ),
    path(
        "contribute/<slug:org_slug>/submissions/",
        ContributeSubmissionView.as_view(),
        name="contribute-submission",
    ),
    *router.urls,
]
