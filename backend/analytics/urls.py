from django.urls import path

from analytics.compare_views import FigureDashboardViewSet
from analytics.entomology_views import W53DashboardViewSet
from analytics.larval_views import LarvalDashboardViewSet
from analytics.prevalence_views import PrevalenceDashboardViewSet
from analytics.snapshot_views import MetricSnapshotViewSet
from analytics.views import AnalyticsViewSet

urlpatterns = [
    path(
        "metric-snapshots/",
        MetricSnapshotViewSet.as_view({"get": "list", "post": "create"}),
        name="metric-snapshots",
    ),
    path(
        "dashboards/operations/",
        FigureDashboardViewSet.as_view({"get": "operations"}),
        name="dashboard-operations",
    ),
    path(
        "dashboards/compare/",
        FigureDashboardViewSet.as_view({"get": "compare"}),
        name="dashboard-compare",
    ),
    path(
        "dashboards/prevalence/",
        PrevalenceDashboardViewSet.as_view({"get": "prevalence"}),
        name="dashboard-prevalence",
    ),
    path(
        "dashboards/larval/",
        LarvalDashboardViewSet.as_view({"get": "larval"}),
        name="dashboard-larval",
    ),
    path(
        "dashboards/entomology/",
        W53DashboardViewSet.as_view({"get": "entomology"}),
        name="dashboard-entomology",
    ),
    path(
        "analytics/operations/",
        AnalyticsViewSet.as_view({"get": "operations"}),
        name="analytics-operations",
    ),
    path(
        "analytics/entomology/",
        AnalyticsViewSet.as_view({"get": "entomology"}),
        name="analytics-entomology",
    ),
    path(
        "analytics/wolbachia-prevalence/",
        AnalyticsViewSet.as_view({"get": "wolbachia"}),
        name="analytics-wolbachia-prevalence",
    ),
    path(
        "analytics/comparison/",
        AnalyticsViewSet.as_view({"get": "comparison"}),
        name="analytics-comparison",
    ),
]
