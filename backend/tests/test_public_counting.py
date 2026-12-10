"""Public egg counting (#458): anonymous link, sanitized upload, idempotent submit, review."""

import hashlib
from datetime import timedelta
from io import BytesIO
from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.db import DatabaseError, connection, transaction
from django.utils import timezone
from PIL import Image
from rest_framework.throttling import ScopedRateThrottle

from accounts.tokens import hash_token
from catalogs.seeds import seed_default_catalogs
from public_counting import services
from public_counting.models import ContributionLink, ContributionUpload, PublicEggSubmission
from uploads.access import UploadActor
from uploads.limits import PUBLIC_EGG_ANNOTATION
from uploads.models import Upload, UploadLease, UploadSource, UploadVerification
from uploads.storage import read_object

MANAGE = "public_counting.manage"
REVIEW = "public_counting.review"
LINKS = "/api/v1/public-counting/links/"
SUBMISSIONS = "/api/v1/public-counting/submissions/"
POINT = {"kind": "point", "x": 1, "y": 1}


def contribute(slug, suffix=""):
    return f"/api/v1/contribute/{slug}/{suffix}"


@pytest.fixture
def staff(org_a, make_member):
    seed_default_catalogs(org_a)
    user, _member = make_member(org_a, [MANAGE, REVIEW])
    return SimpleNamespace(actor=UploadActor(user, org_a), user=user, org=org_a)


def enable(staff, *, licence="v1"):
    services.publish_licence(staff.actor, licence, {"es-MX": "Licencia de prueba", "en": "Test"})
    services.update_settings(staff.actor, True, 10)


def new_link(staff, **overrides):
    values = {"label": "", "expires_at": timezone.now() + timedelta(days=7), "max_submissions": 5}
    values.update(overrides)
    return services.create_link(staff.actor, values)


def public_upload(staff, link, *, width=4, height=3):
    """Stored like the anonymous path stores it, without the private file (consumer tests)."""
    anonymous = Upload.objects.create(
        organization=staff.org,
        purpose=PUBLIC_EGG_ANNOTATION,
        content_type="image/png",
        size_bytes=1,
        sha256="0" * 64,
    )
    lease = UploadLease.objects.create(
        organization=staff.org, upload=anonymous, revision=1, expires_at=timezone.now()
    )
    source = UploadSource.objects.create(
        organization=staff.org,
        upload=anonymous,
        lease=lease,
        object_key=f"verified/{uuid4().hex}.bin",
        size_bytes=1,
        sha256="1" * 64,
    )
    UploadVerification.objects.create(
        organization=staff.org,
        upload=anonymous,
        source=source,
        object_key=source.object_key,
        size_bytes=1,
        sha256="1" * 64,
        content_type="image/png",
        width=width,
        height=height,
    )
    ContributionUpload.objects.create(organization=staff.org, link=link, upload=anonymous)
    return anonymous


def submission_body(upload, **overrides):
    body = {
        "client_submission_id": str(uuid4()),
        "upload_id": str(upload.public_id),
        "image_width": 4,
        "image_height": 3,
        "marks": [POINT],
        "tool_version": "test",
        "licence_version": "v1",
        "licence_accepted": True,
    }
    body.update(overrides)
    return body


def post_submission(api_client, slug, token, body):
    return api_client.post(
        contribute(slug, "submissions/"), body, format="json", HTTP_X_CONTRIBUTION_TOKEN=token
    )


# --- AC 1: one uniform 404 ---------------------------------------------------------------------


@pytest.mark.django_db
@pytest.mark.parametrize("case", ["off", "unknown_org", "wrong", "missing", "expired", "revoked"])
def test_every_public_route_answers_uniform_404(staff, api_client, monkeypatch, case):
    enable(staff)
    link, token = new_link(staff)
    slug = staff.org.slug
    if case == "off":
        services.update_settings(staff.actor, False, 10)
    elif case == "unknown_org":
        slug = "no-such-org"
    elif case == "wrong":
        token = "A" * 43
    elif case == "missing":
        token = ""
    elif case == "expired":
        later = timezone.now() + timedelta(days=8)
        monkeypatch.setattr("public_counting.services.server_now", lambda: later)
    elif case == "revoked":
        services.revoke_link(
            staff.actor, link.pk, {"reason_code": "data-entry-error", "reason": ""}
        )
    headers = {"HTTP_X_CONTRIBUTION_TOKEN": token} if token else {}
    answers = [
        api_client.get(contribute(slug), **headers),
        api_client.post(contribute(slug, "uploads/"), b"x", content_type="image/png", **headers),
        api_client.post(contribute(slug, "submissions/"), {}, format="json", **headers),
    ]
    for answer in answers:
        assert (answer.status_code, answer.data["code"]) == (404, "contribution_link_unavailable")


@pytest.mark.django_db
def test_public_page_shows_licence_and_limits_only(staff, api_client):
    enable(staff)
    _link, token = new_link(staff)
    answer = api_client.get(
        contribute(staff.org.slug) + "?locale=en", HTTP_X_CONTRIBUTION_TOKEN=token
    )
    assert answer.status_code == 200
    assert answer.data["licence"] == {"version": "v1", "locale": "en", "body": "Test"}
    assert set(answer.data) == {"organization", "licence", "limits"}
    assert answer.data["organization"] == {"name": staff.org.name}
    assert answer["Cache-Control"] == "no-store"


@pytest.mark.django_db
def test_switch_cannot_turn_on_without_a_licence(staff, api_client):
    api_client.force_authenticate(staff.user)
    answer = api_client.put(
        "/api/v1/public-counting/settings/",
        {"enabled": True, "default_link_quota": 10},
        format="json",
    )
    assert (answer.status_code, answer.data["code"]) == (409, "contribution_licence_required")


# --- AC 2: the token is shown once and stored only hashed --------------------------------------


@pytest.mark.django_db
def test_link_token_is_returned_once_and_stored_hashed(staff, api_client):
    enable(staff)
    api_client.force_authenticate(staff.user)
    created = api_client.post(
        LINKS,
        {"label": "Taller", "expires_at": (timezone.now() + timedelta(days=3)).isoformat()},
        format="json",
    )
    assert created.status_code == 201
    token = created.data["token"]
    assert len(token) == 43
    assert created.data["max_submissions"] == 10  # the settings default
    stored = ContributionLink.objects.get()
    assert stored.token_hash == hash_token(token)
    listed = api_client.get(LINKS)
    assert listed.status_code == 200
    assert token not in str(listed.data)
    assert "token" not in listed.data["results"][0]
    with connection.cursor() as cursor:
        cursor.execute("SELECT * FROM public_counting_contributionlink")
        assert token not in str(cursor.fetchall())


# --- AC 3/4: upload, sanitize, submit, idempotency ---------------------------------------------


def jpeg_with_gps():
    image = Image.new("RGB", (8, 6), color="white")
    exif = Image.Exif()
    exif[0x8825] = {1: "N", 2: (19.0, 26.0, 0.0)}  # GPSInfo
    exif[0x010F] = "SyntheticCam"
    output = BytesIO()
    image.save(output, "JPEG", exif=exif)
    return output.getvalue()


@pytest.mark.django_db(transaction=True)
def test_anonymous_upload_is_sanitized_and_submission_is_idempotent(
    org_a, make_member, api_client, settings, tmp_path
):
    settings.UPLOADS_PRIVATE_ROOT = tmp_path / "private"
    seed_default_catalogs(org_a)
    user, _member = make_member(org_a, [MANAGE, REVIEW])
    staff = SimpleNamespace(actor=UploadActor(user, org_a), user=user, org=org_a)
    enable(staff)
    _link, token = new_link(staff)
    original = jpeg_with_gps()
    assert b"SyntheticCam" in original
    uploaded = api_client.post(
        contribute(org_a.slug, "uploads/"),
        original,
        content_type="image/jpeg",
        HTTP_X_CONTRIBUTION_TOKEN=token,
    )
    assert uploaded.status_code == 201, uploaded.data
    assert (uploaded.data["image_width"], uploaded.data["image_height"]) == (8, 6)
    upload = Upload.objects.get(public_id=uploaded.data["upload_id"])
    assert upload.uploader_id is None
    assert upload.purpose == PUBLIC_EGG_ANNOTATION
    stored = read_object(upload.verification.object_key)
    assert b"SyntheticCam" not in stored
    with Image.open(BytesIO(stored)) as cleaned:
        assert not cleaned.getexif()
    # Only the sanitized object exists: the original (with GPS) never reached storage.
    stored_files = [path.read_bytes() for path in settings.UPLOADS_PRIVATE_ROOT.rglob("*.bin")]
    assert stored_files == [stored]
    # The anonymous upload is never downloadable through the attachment route.
    api_client.force_authenticate(user)
    assert api_client.get(f"/api/v1/attachments/{upload.public_id}/download/").status_code == 404
    api_client.force_authenticate(None)
    body = submission_body(upload, image_width=8, image_height=6)
    first = post_submission(api_client, org_a.slug, token, body)
    assert first.status_code == 201, first.data
    assert first.data["status"] == "pending_review"
    again = post_submission(api_client, org_a.slug, token, body)
    assert again.data == first.data
    assert PublicEggSubmission.objects.count() == 1
    other = post_submission(
        api_client, org_a.slug, token, {**body, "client_submission_id": str(uuid4())}
    )
    assert (other.status_code, other.data["code"]) == (409, "contribution_submission_conflict")
    # Reviewer reads the image through the rechecked review route.
    api_client.force_authenticate(user)
    image = api_client.get(f"{SUBMISSIONS}{first.data['public_id']}/image/")
    assert image.status_code == 200
    assert image.content == stored


@pytest.mark.django_db
def test_upload_refuses_unsupported_type_and_oversize(staff, api_client, settings):
    enable(staff)
    _link, token = new_link(staff)
    pdf = api_client.post(
        contribute(staff.org.slug, "uploads/"),
        b"%PDF-1.4",
        content_type="application/pdf",
        HTTP_X_CONTRIBUTION_TOKEN=token,
    )
    assert pdf.data["fields"]["file"][0]["code"] == "upload_type_not_allowed"
    settings.UPLOAD_MAX_BYTES = 4
    big = api_client.post(
        contribute(staff.org.slug, "uploads/"),
        b"12345",
        content_type="image/png",
        HTTP_X_CONTRIBUTION_TOKEN=token,
    )
    assert big.data["fields"]["file"][0]["code"] == "upload_too_large"


# --- AC 5: throttles and quotas ----------------------------------------------------------------


@pytest.mark.django_db
def test_public_reads_are_throttled_per_client(staff, api_client, monkeypatch):
    monkeypatch.setattr(
        ScopedRateThrottle,
        "THROTTLE_RATES",
        {**ScopedRateThrottle.THROTTLE_RATES, "contribute_read": "1/min"},
    )
    enable(staff)
    _link, token = new_link(staff)
    assert (
        api_client.get(contribute(staff.org.slug), HTTP_X_CONTRIBUTION_TOKEN=token).status_code
        == 200
    )
    throttled = api_client.get(contribute(staff.org.slug), HTTP_X_CONTRIBUTION_TOKEN=token)
    assert (throttled.status_code, throttled.data["code"]) == (429, "throttled")
    assert int(throttled["Retry-After"]) > 0


@pytest.mark.django_db
def test_link_quota_and_review_backlog_answer_429(staff, api_client, settings):
    enable(staff)
    link, token = new_link(staff, max_submissions=1)
    ok = post_submission(
        api_client, staff.org.slug, token, submission_body(public_upload(staff, link))
    )
    assert ok.status_code == 201
    over = post_submission(
        api_client, staff.org.slug, token, submission_body(public_upload(staff, link))
    )
    assert (over.status_code, over.data["code"]) == (429, "contribution_quota_exceeded")
    settings.PUBLIC_COUNTING_PENDING_CEILING = 1
    other, other_token = new_link(staff)
    backlog = post_submission(
        api_client, staff.org.slug, other_token, submission_body(public_upload(staff, other))
    )
    assert (backlog.status_code, backlog.data["code"]) == (429, "contribution_review_backlog")


@pytest.mark.django_db
def test_upload_daily_cap_answers_429(staff, api_client, settings):
    enable(staff)
    link, token = new_link(staff)
    settings.PUBLIC_COUNTING_LINK_DAILY_CAP = 1
    public_upload(staff, link)
    answer = api_client.post(
        contribute(staff.org.slug, "uploads/"),
        b"x",
        content_type="image/png",
        HTTP_X_CONTRIBUTION_TOKEN=token,
    )
    assert (answer.status_code, answer.data["code"]) == (429, "contribution_quota_exceeded")


# --- AC 9: licence -----------------------------------------------------------------------------


@pytest.mark.django_db
def test_licence_must_be_accepted_and_current(staff, api_client):
    enable(staff)
    link, token = new_link(staff)
    upload = public_upload(staff, link)
    refused = post_submission(
        api_client, staff.org.slug, token, submission_body(upload, licence_accepted=False)
    )
    assert refused.data["fields"]["licence_accepted"][0]["code"] == (
        "contribution_licence_not_accepted"
    )
    services.publish_licence(staff.actor, "v2", {"es-MX": "Nueva"})
    stale = post_submission(api_client, staff.org.slug, token, submission_body(upload))
    assert (stale.status_code, stale.data["code"]) == (409, "contribution_licence_outdated")
    assert stale.data["fields"]["licence_version"][0]["params"] == {"version": "v2"}


@pytest.mark.django_db
def test_marks_are_revalidated_against_the_verified_image(staff, api_client):
    enable(staff)
    link, token = new_link(staff)
    upload = public_upload(staff, link)
    outside = post_submission(
        api_client,
        staff.org.slug,
        token,
        submission_body(upload, marks=[{"kind": "point", "x": 4, "y": 0}]),
    )
    assert outside.data["fields"]["annotation"][0]["code"] == "lab_annotation_out_of_bounds"
    empty = post_submission(api_client, staff.org.slug, token, submission_body(upload, marks=[]))
    assert empty.status_code == 201  # a photo without eggs is a useful negative example


# --- AC 6: review, permissions and isolation ---------------------------------------------------


def pending_submission(staff, api_client):
    enable(staff)
    link, token = new_link(staff)
    answer = post_submission(
        api_client, staff.org.slug, token, submission_body(public_upload(staff, link))
    )
    return answer.data["public_id"]


@pytest.mark.django_db
def test_reviewer_decides_voids_and_decides_again(staff, api_client):
    identifier = pending_submission(staff, api_client)
    api_client.force_authenticate(staff.user)
    queue = api_client.get(SUBMISSIONS, {"status": "pending_review"})
    assert [row["id"] for row in queue.data["results"]] == [identifier]
    accepted = api_client.post(
        f"{SUBMISSIONS}{identifier}/decision/",
        {"outcome": "accepted", "reason_code": "valid_annotation", "expected_revision": 0},
        format="json",
    )
    assert (accepted.status_code, accepted.data["status"]) == (200, "accepted")
    stale = api_client.post(
        f"{SUBMISSIONS}{identifier}/decision/",
        {"outcome": "rejected", "reason_code": "duplicate", "expected_revision": 0},
        format="json",
    )
    assert (stale.status_code, stale.data["code"]) == (409, "stale_revision")
    voided = api_client.post(
        f"{SUBMISSIONS}{identifier}/decision/void/",
        {"reason_code": "data-entry-error", "reason": "", "expected_revision": 1},
        format="json",
    )
    assert (voided.status_code, voided.data["status"]) == (200, "pending_review")
    rejected = api_client.post(
        f"{SUBMISSIONS}{identifier}/decision/",
        {"outcome": "rejected", "reason_code": "personal_data", "expected_revision": 2},
        format="json",
    )
    assert rejected.data["status"] == "rejected"
    assert [d["outcome"] for d in rejected.data["decisions"]] == ["accepted", "rejected"]
    assert rejected.data["decisions"][0]["void"]["reason_code"] == "data-entry-error"


@pytest.mark.django_db
def test_accept_requires_matching_reason_and_other_requires_text(staff, api_client):
    identifier = pending_submission(staff, api_client)
    api_client.force_authenticate(staff.user)
    wrong = api_client.post(
        f"{SUBMISSIONS}{identifier}/decision/",
        {"outcome": "accepted", "reason_code": "duplicate", "expected_revision": 0},
        format="json",
    )
    assert wrong.data["fields"]["reason_code"][0]["code"] == "invalid_choice"
    short = api_client.post(
        f"{SUBMISSIONS}{identifier}/decision/",
        {"outcome": "rejected", "reason_code": "other", "reason": "x", "expected_revision": 0},
        format="json",
    )
    assert short.data["fields"]["reason"][0]["code"] == "void_reason_too_short"


@pytest.mark.django_db
def test_review_requires_permission_and_hides_other_organizations(
    staff, api_client, make_member, org_b
):
    identifier = pending_submission(staff, api_client)
    plain, _ = make_member(staff.org, ["egg_count.read"])
    api_client.force_authenticate(plain)
    assert api_client.get(SUBMISSIONS).status_code == 403
    assert api_client.get(f"{SUBMISSIONS}{identifier}/").status_code == 403
    foreign, _ = make_member(org_b, [REVIEW])
    api_client.force_authenticate(foreign)
    assert api_client.get(f"{SUBMISSIONS}{identifier}/").status_code == 404
    decision = api_client.post(
        f"{SUBMISSIONS}{identifier}/decision/",
        {"outcome": "accepted", "reason_code": "valid_annotation", "expected_revision": 0},
        format="json",
    )
    assert decision.status_code == 404
    assert api_client.get(SUBMISSIONS).data["results"] == []


@pytest.mark.django_db
def test_public_facts_and_anonymous_uploads_are_guarded_in_sql(staff, api_client):
    identifier = pending_submission(staff, api_client)
    for statement in (
        "UPDATE public_counting_publiceggsubmission SET box_count = 9 WHERE public_id = %s",
        "DELETE FROM public_counting_publiceggsubmission WHERE public_id = %s",
    ):
        with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(statement, [identifier])
    with pytest.raises(DatabaseError), transaction.atomic():
        Upload.objects.create(
            organization=staff.org, content_type="image/png", size_bytes=1, sha256="0" * 64
        )


def test_seeded_profiles_hold_the_new_codes():
    from organizations.defaults import DEFAULT_PROFILE_PERMISSIONS

    assert {MANAGE, REVIEW} <= set(DEFAULT_PROFILE_PERMISSIONS["admin"])
    assert REVIEW in DEFAULT_PROFILE_PERMISSIONS["entomologist"]
    assert MANAGE not in DEFAULT_PROFILE_PERMISSIONS["entomologist"]


def test_token_hash_is_sha256():
    assert hash_token("abc") == hashlib.sha256(b"abc").hexdigest()


# --- AC 7: W72 selects only accepted, non-voided public rows -----------------------------------


@pytest.mark.django_db
def test_w72_public_source_selects_only_accepted_unvoided_submissions(
    staff, api_client, monkeypatch
):
    from lab.annotation_exports import create_annotation_export, record_export_failure
    from public_counting.models import PublicExportItem

    monkeypatch.setattr("lab.tasks.build_egg_annotation_export.delay", lambda *_: None)
    enable(staff)
    link, token = new_link(staff)
    ids = [
        post_submission(
            api_client, staff.org.slug, token, submission_body(public_upload(staff, link))
        ).data["public_id"]
        for _ in range(4)
    ]
    accepted, voided, rejected, _pending = ids
    review = {"reason_code": "valid_annotation", "reason": "", "expected_revision": 0}
    services.decide(staff.actor, accepted, {**review, "outcome": "accepted"})
    services.decide(staff.actor, voided, {**review, "outcome": "accepted"})
    services.void_decision(
        staff.actor,
        voided,
        {"reason_code": "data-entry-error", "reason": "", "expected_revision": 1},
    )
    services.decide(
        staff.actor, rejected, {**review, "outcome": "rejected", "reason_code": "duplicate"}
    )
    today = timezone.localdate()
    base = {"date_from": today, "date_to": today, "format": "coco", "include_voided": True}
    from organizations.models import all_scope

    member = staff.user.memberships.get(organization=staff.org)
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    profile = member.profiles.get()
    profile.permission_codes = [*profile.permission_codes, "egg_annotation.export"]
    profile.scope = all_scope()
    profile.save(update_fields=["permission_codes", "scope"])
    public = create_annotation_export(staff.actor, {**base, "source": "public"})
    selected = PublicExportItem.objects.filter(export=public)
    assert [str(row.submission.public_id) for row in selected] == [accepted]
    record_export_failure(public.pk)  # one active export per requester
    lab_only = create_annotation_export(staff.actor, {**base, "source": "lab"})
    assert not PublicExportItem.objects.filter(export=lab_only).exists()


# --- AC 8: nothing outside the review and the W72 dataset reads public rows --------------------


def test_only_the_dataset_export_reads_public_counting():
    """W35, W53, the portal and official exports never see public rows: no module imports them."""
    from pathlib import Path

    backend = Path(__file__).resolve().parents[1]
    allowed = {
        "lab/annotation_exports.py",  # W72 source=public|both
        "organizations/defaults.py",  # permission codes only
        "config/urls.py",
    }
    readers = {
        path.relative_to(backend).as_posix()
        for path in backend.rglob("*.py")
        if ".venv" not in path.parts
        and path.parts[len(backend.parts)] not in {"public_counting", "tests"}
        and "public_counting" in path.read_text(encoding="utf-8")
    }
    assert readers <= allowed | {"config/settings/base.py"}
