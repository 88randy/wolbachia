"""Routes of the privacy app, mounted under `/api/v1/` by `config.urls`."""

from django.urls import path, re_path
from rest_framework.routers import SimpleRouter

from privacy.institution_views import InstitutionIndicatorView
from privacy.notice_views import (
    NoticeVersionViewSet,
    PrivacyNoticeAcknowledgmentView,
    PrivacyNoticeView,
)
from privacy.views import (
    ApiKeyViewSet,
    ArcoRequestViewSet,
    ExportJobViewSet,
    ExportLogViewSet,
    ExportViewSet,
    PortalCoverageView,
    PortalDownloadFileView,
    PortalDownloadsView,
    PortalHomeView,
    PortalLogoView,
    PortalReleasesByWeekView,
    PortalSettingsViewSet,
    RetentionViewSet,
    TransferAuthorizationViewSet,
)

router = SimpleRouter()
router.register("data-transfers", TransferAuthorizationViewSet, basename="data-transfer")
router.register("export", ExportViewSet, basename="export")
router.register("export-jobs", ExportJobViewSet, basename="export-job")
router.register("export-log", ExportLogViewSet, basename="export-log")
router.register("arco-requests", ArcoRequestViewSet, basename="arco-request")
router.register("portal-settings", PortalSettingsViewSet, basename="portal-settings")
router.register("api-keys", ApiKeyViewSet, basename="api-key")

urlpatterns = [
    path("privacy-notice/", PrivacyNoticeView.as_view(), name="privacy-notice"),
    path(
        "privacy-notice/acknowledgments/",
        PrivacyNoticeAcknowledgmentView.as_view(),
        name="privacy-notice-acknowledgment",
    ),
    path(
        "privacy-notice/versions/",
        NoticeVersionViewSet.as_view({"get": "list", "post": "create"}),
        name="privacy-notice-versions",
    ),
    path(
        "institution/<slug:indicator>/",
        InstitutionIndicatorView.as_view(),
        name="institution-indicator",
    ),
    path("portal/<slug:org_slug>/", PortalHomeView.as_view(), name="portal-home"),
    path(
        "portal/<slug:org_slug>/releases-by-week/",
        PortalReleasesByWeekView.as_view(),
        name="portal-releases-by-week",
    ),
    path("portal/<slug:org_slug>/logo/", PortalLogoView.as_view(), name="portal-logo"),
    path(
        "portal/<slug:org_slug>/downloads/",
        PortalDownloadsView.as_view(),
        name="portal-downloads",
    ),
    re_path(
        r"^portal/(?P<org_slug>[-a-zA-Z0-9_]+)/downloads/"
        r"(?P<file_name>(?:releases_by_week|coverage)\.(?:csv|pdf))$",
        PortalDownloadFileView.as_view(),
        name="portal-download-file",
    ),
    path("portal/<slug:org_slug>/coverage/", PortalCoverageView.as_view(), name="portal-coverage"),
    path("retention/", RetentionViewSet.as_view({"get": "overview"}), name="retention"),
    *router.urls,
]
