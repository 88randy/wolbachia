from django.urls import include, path
from rest_framework.routers import SimpleRouter

from lab.annotation_export_views import EggAnnotationExportViewSet
from lab.annotation_views import EggAnnotationViewSet
from lab.independent_qa.views import EggPaddleViewSet, LabQAPolicyViewSet, RecountViewSet
from lab.larval.views import LarvalModuleViewSet, LarvalProtocolViewSet, LarvalSurveyViewSet
from lab.pcr.views import ExternalLabViewSet, PcrBatchViewSet
from lab.shipments.views import MaterialRequestViewSet, UiebShipmentViewSet
from lab.views import (
    EggCountViewSet,
    LabDiscrepancyViewSet,
    LabMethodViewSet,
    LabReceptionViewSet,
    LabRejectionViewSet,
    ReceptionPolicyViewSet,
    RecountRequestViewSet,
)

router = SimpleRouter()
router.register(
    "lab/egg-annotation-exports", EggAnnotationExportViewSet, basename="egg-annotation-export"
)
router.register("egg-annotations", EggAnnotationViewSet, basename="egg-annotation")
router.register("uieb-shipments", UiebShipmentViewSet, basename="uieb-shipment")
router.register("material-requests", MaterialRequestViewSet, basename="material-request")
router.register("recounts", RecountViewSet, basename="recount")
router.register("lab-qa-policy", LabQAPolicyViewSet, basename="lab-qa-policy")
router.register("egg-paddles", EggPaddleViewSet, basename="egg-paddle")
router.register("egg-counts", EggCountViewSet, basename="egg-count")
router.register("lab-rejections", LabRejectionViewSet, basename="lab-rejection")
router.register("lab-receptions", LabReceptionViewSet, basename="lab-reception")
router.register(
    "lab-reception-discrepancies", LabDiscrepancyViewSet, basename="lab-reception-discrepancy"
)
router.register("lab-methods", LabMethodViewSet, basename="lab-method")
router.register(
    "lab-reception-incident-policy",
    ReceptionPolicyViewSet,
    basename="lab-reception-incident-policy",
)
router.register("external-labs", ExternalLabViewSet, basename="external-lab")
router.register("pcr-batches", PcrBatchViewSet, basename="pcr-batch")
router.register("recount-requests", RecountRequestViewSet, basename="recount-request")
router.register("larval-surveys", LarvalSurveyViewSet, basename="larval-survey")
router.register("larval-protocols", LarvalProtocolViewSet, basename="larval-protocol")
router.register("larval-module", LarvalModuleViewSet, basename="larval-module")
urlpatterns = [path("", include("lab.samples.urls")), *router.urls]
