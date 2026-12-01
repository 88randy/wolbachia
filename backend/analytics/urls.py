from django.urls import path

from analytics.entomology_views import W53DashboardViewSet
from analytics.views import AnalyticsViewSet

urlpatterns = [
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
