"""Existing domain selectors remain the authority for each label identity."""

from typing import Any, cast
from uuid import UUID

from django.db.models import QuerySet
from django.http import Http404
from rest_framework.exceptions import PermissionDenied

from inventory.access import scoped_inventory
from inventory.models import Lot
from lab.samples.models import WolbachiaSample
from lab.samples.selectors import sample_rows
from organizations.selectors import filter_by_scope
from ovitraps.models import Bag, Ovitrap
from releases.models import ReleaseDevice
from releases.selectors import scoped_devices
from reporting.models import LabelPrintReceipt
from reporting.permissions import LABEL_PERMISSIONS, READ_PERMISSIONS
from uploads.access import UploadActor, current_scope

LabelSubject = Lot | Ovitrap | Bag | ReleaseDevice | WolbachiaSample


def label_subject(actor: UploadActor, kind: str, identity: UUID) -> LabelSubject:
    if kind not in LABEL_PERMISSIONS:
        raise Http404
    scope = current_scope(actor)
    actions = (READ_PERMISSIONS[kind], LABEL_PERMISSIONS[kind])
    if any(action not in scope.permissions for action in actions):
        raise PermissionDenied
    rows: QuerySet[Any]
    lookup = "pk"
    if kind == "lot":
        rows = Lot.objects.filter(pk=identity)
        for action in actions:
            rows = scoped_inventory(rows, actor, action)
    elif kind == "sample":
        rows = sample_rows(actor, actions[0]).filter(pk=identity)
        rows = rows.filter(pk__in=sample_rows(actor, actions[1]).values("pk"))
    elif kind == "release-device":
        rows = scoped_devices(actor, actions[0]).filter(pk=identity)
        rows = rows.filter(pk__in=scoped_devices(actor, actions[1]).values("pk"))
    else:
        if kind == "ovitrap":
            rows = Ovitrap.objects.all()
            lookup = "client_uuid"
        else:
            rows = Bag.objects.select_related("reading")
        rows = rows.filter(organization=actor.organization, **{lookup: identity})
        for action in actions:
            rows = filter_by_scope(rows, scope, action)
    subject = rows.first()
    if subject is None:
        raise Http404
    return cast(LabelSubject, subject)


def label_prints(actor: UploadActor, kind: str, identity: UUID) -> QuerySet[LabelPrintReceipt]:
    label_subject(actor, kind, identity)
    return LabelPrintReceipt.objects.filter(
        organization=actor.organization, resource_type=kind, resource_id=identity
    ).order_by("-created_at", "-id")
