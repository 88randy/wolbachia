"""Five explicit domain routes share only rendering and receipt mechanics."""

from django.urls import path
from rest_framework.renderers import JSONRenderer

from reporting.views import (
    BagLabelViewSet,
    LotLabelViewSet,
    OvitrapLabelViewSet,
    ReleaseDeviceLabelViewSet,
    SampleLabelViewSet,
)

urlpatterns = []
for resource, view in (
    ("lots", LotLabelViewSet),
    ("ovitraps", OvitrapLabelViewSet),
    ("bags", BagLabelViewSet),
    ("release-devices", ReleaseDeviceLabelViewSet),
    ("wolbachia-samples", SampleLabelViewSet),
):
    urlpatterns.extend(
        [
            path(
                f"{resource}/<str:id>/labels/",
                view.as_view({"get": "labels"}),
                name=f"{resource}-labels",
            ),
            path(
                f"{resource}/<str:id>/label-prints/",
                view.as_view({"get": "prints"}, renderer_classes=[JSONRenderer]),
                name=f"{resource}-label-prints",
            ),
        ]
    )
