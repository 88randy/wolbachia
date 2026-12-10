"""Routes of the holidays app, mounted under `/api/v1/` by `config.urls`."""

from django.urls import path

from holidays.views import BusinessDaysViewSet, HolidayCalendarViewSet

# Explicit routes: both answer one object, so they are not router `list` actions (no paging).
urlpatterns = [
    path(
        "holiday-calendars/",
        HolidayCalendarViewSet.as_view({"get": "overview", "post": "create"}),
        name="holiday-calendars",
    ),
    path("business-days/", BusinessDaysViewSet.as_view({"get": "overview"}), name="business-days"),
]
