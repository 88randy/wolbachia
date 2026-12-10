"""Review queue reads: the status is derived from the newest non-voided decision."""

from typing import Any

from django.db.models import Count, OuterRef, QuerySet, Subquery, Value
from django.db.models.functions import Coalesce
from django.urls import reverse

from organizations.models import Organization
from public_counting.models import (
    ContributionLink,
    PublicEggSubmission,
    PublicSubmissionDecision,
    PublicSubmissionDecisionVoid,
)

STATUSES = ("pending_review", "accepted", "rejected")


def submission_rows(organization: Organization) -> QuerySet[PublicEggSubmission]:
    active = PublicSubmissionDecision.objects.filter(
        submission=OuterRef("pk"), void__isnull=True
    ).order_by("-revision")
    decisions = PublicSubmissionDecision.objects.filter(submission=OuterRef("pk"))
    voids = PublicSubmissionDecisionVoid.objects.filter(decision__submission=OuterRef("pk"))
    return (
        PublicEggSubmission.objects.filter(organization=organization)
        .select_related("link")
        .annotate(
            status=Coalesce(Subquery(active.values("outcome")[:1]), Value("pending_review")),
            decision_count=Coalesce(
                Subquery(
                    decisions.order_by().values("submission").annotate(n=Count("pk")).values("n")
                ),
                0,
            ),
            void_count=Coalesce(
                Subquery(
                    voids.order_by()
                    .values("decision__submission")
                    .annotate(n=Count("pk"))
                    .values("n")
                ),
                0,
            ),
        )
        .order_by("-created_at", "-id")
    )


def accepted_public_rows(organization: Organization) -> QuerySet[PublicEggSubmission]:
    """The only public rows a dataset may select: an accepted decision that is not voided."""
    return PublicEggSubmission.objects.filter(
        organization=organization,
        decisions__outcome="accepted",
        decisions__void__isnull=True,
    ).distinct()


def submission_projection(row: PublicEggSubmission, *, detail: bool = False) -> dict[str, Any]:
    body: dict[str, Any] = {
        "id": row.public_id,
        "reference": str(row.public_id)[:8],
        "link_code": row.link.code,
        "status": row.status,  # type: ignore[attr-defined]
        "revision": row.decision_count + row.void_count,  # type: ignore[attr-defined]
        "box_count": row.box_count,
        "point_count": row.point_count,
        "licence_version": row.licence_version,
        "created_at": row.created_at,
    }
    if detail:
        body.update(
            image_url=reverse("public-submission-image", kwargs={"pk": row.public_id}),
            image_width=row.image_width,
            image_height=row.image_height,
            marks=row.marks,
            tool_version=row.tool_version,
            elapsed_seconds=row.elapsed_seconds,
            decisions=[
                {
                    "revision": decision.revision,
                    "outcome": decision.outcome,
                    "reason_code": decision.reason_code,
                    "reason": decision.reason,
                    "author": decision.created_by_id,
                    "created_at": decision.created_at,
                    "void": None
                    if not hasattr(decision, "void")
                    else {
                        "revision": decision.void.revision,
                        "reason_code": decision.void.reason_code,
                        "reason": decision.void.reason,
                        "author": decision.void.created_by_id,
                        "created_at": decision.void.created_at,
                    },
                }
                for decision in row.decisions.select_related("void").order_by("revision")
            ],
        )
    return body


def link_projection(link: ContributionLink) -> dict[str, Any]:
    revocation = getattr(link, "revocation", None)
    return {
        "id": link.pk,
        "code": link.code,
        "label": link.label,
        "expires_at": link.expires_at,
        "max_submissions": link.max_submissions,
        "submission_count": getattr(link, "submission_count", 0),
        "revoked_at": revocation.created_at if revocation else None,
        "created_at": link.created_at,
    }
