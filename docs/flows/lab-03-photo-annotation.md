# LAB-03: count in photo, annotation and dataset export (W35 annotate, W72)

- **Roles:** entomologist (W35 `/lab/egg-counts/$bagCode/annotate`: `egg_count.create` + `field.upload`); admin (W72 `/lab/annotation-exports`: `egg_annotation.export`, admin-only by default; photo correction also needs `egg_count.void`).
- **Goal:** the entomologist photographs the egg paddle, marks every egg with a box or a point, and the number of marks becomes the official count (same command as LAB-02). The image and marks are kept with the count. An admin exports the annotated photos as a COCO or YOLO training dataset, built by the worker and downloaded as a ZIP.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO. Upload, mark validation, count with annotation, read-back and image download (A1–A6), and W72 COCO and YOLO exports with download and checksum (X1–X7) were replayed. Web Vitest: annotation 93/93, W72 24/24. Backend files pass. Two business-rule notes: export is admin-only (G1) and exporting reveals counts to the admin, which removes them from blind recounts of those bags (G2).

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W35 annotate)
  participant API as /api/v1
  participant WK as Celery worker
  actor A as Admin (W72)
  E->>API: POST /field/uploads/ {purpose egg_annotation, sha256, size} -> PUT content -> finalize
  API-->>E: verified, image_width/height
  E->>API: POST /bags/{id}/counts/ {value = marks, expected_revision, annotation{upload_id, marks[], tool_version, elapsed_seconds}}
  API-->>E: 201 count + annotation_id (atomic)
  E->>API: GET /egg-counts/{id}/annotation/, GET /attachments/{id}/download/
  A->>API: POST /lab/egg-annotation-exports/ {date_from, date_to, format coco|yolo, author?, include_voided?}
  API-->>A: 201 queued (selection sealed, counts disclosed to A)
  WK->>API: build ZIP -> ready (sha256, size, counts)
  A->>API: GET /lab/egg-annotation-exports/{id}/ (poll), GET …/download/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W35 queue → annotate | open the bag | `GET /egg-counts/queue/?code` | bag, `expected_revision` | 2 | COMPLETO-RECORRIDO (A1) |
| 2 | W35 annotate | choose or drop a photo | `POST /field/uploads/` (`purpose: egg_annotation`), `PUT …/content/`, `POST …/finalize/` (`annotation-upload.ts:80-106`) | verified 64×48 | 3 | COMPLETO-RECORRIDO (A2) |
| 3 | W35 canvas | mark eggs (boxes, points), save | `POST /bags/{id}/counts/` with `annotation` (`annotation-command.ts:16-43`) | count 3 = 2 boxes + 1 point, `annotation_id` | 4 | COMPLETO-RECORRIDO (A3, A4) |
| 4 | W35 / history | view the annotated count | `GET /egg-counts/{id}/annotation/` (`annotation-query.ts:10`), `GET /attachments/{id}/download/` (`:23`) | marks and image (PNG) | — | COMPLETO-RECORRIDO (A5, A6) |
| 5 | W35 history "Correct with photo" | void + replacement annotation | `POST /egg-counts/{id}/void/` with `replacement.annotation` | needs `egg_count.void` (admin by default) | — | COMPLETO-AUTO (`annotation-submit.test.tsx` "replacement annotation uses the atomic void command…"); not replayed (LAB-02-G2) |
| 6 | W72 | request export | `POST /lab/egg-annotation-exports/` (`use-annotation-export-create.ts:55`) | 201 `queued`; a second active one → 409 | 7 | COMPLETO-RECORRIDO (X1–X3) |
| 7 | W72 history | poll, download | `GET /lab/egg-annotation-exports/` (`annotation-export-query.ts:26`), `GET …/{id}/download/` (direct link) | `ready` in ≤ 2 s; ZIP with images, `annotations.json`, `points.json`, `manifest.csv`, `README.txt`; SHA-256 matches | — | COMPLETO-RECORRIDO (X4–X7) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a5/lab03.py`. The PNG (64×48) is generated in the script. Bag `B-2026W49-0806` (seed, week 2026-W49, `has_eggs: true`).

- **A1:** queue item revision 0.
- **A2:** upload with `purpose: egg_annotation` → 201 / 204 / `verified`, `image_width: 64`, `image_height: 48`. A second upload without purpose → verified too.
- **A3 (validations):** value 5 with 3 marks → 400 `lab_annotation_value_mismatch` (`count: 3`). Point at x = 64 → 400 `lab_annotation_out_of_bounds` (`index 2`). Box past the edge → same. Fractional x → 400 `annotation.marks.2.x invalid`. Upload without purpose → 409 `lab_annotation_image_required`. `demo-entomologist-2` using the other user's upload → 404.
- **A4:** count with 2 boxes + 1 point → 201, value 3, ordinal 1, rules pinned, `annotation_id` set.
- **A5:** annotation read → marks, `box_count 2`, `point_count 1`, `tool_version aedesvision-web-1`, `elapsed_seconds 42`; image download → 200 `image/png`.
- **A6:** `/egg-annotations/?code=` → 1. `demo-entomologist-2` annotation read → 404 (blind QA, LAB-02-G1).
- **X1–X2:** entomologist export → 403. Range over 366 days → 400 `annotation_export_date_range` (`max_days 366`). Format `voc` → 400 `invalid_choice`.
- **X3:** admin COCO for 2026-12-07 → 201 `queued`. A YOLO request while it is active → 409 `annotation_export_in_progress`. Download before ready → 409 `annotation_export_not_ready`.
- **X4–X5:** ready in ≤ 2 s: 1 image, 2 boxes, 1 point, 2317 bytes. Download → 200 `application/zip`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`, SHA-256 equal to the job's. Entries: `images/<annotation uuid>.png`, `points.json`, `manifest.csv`, `annotations.json`, `README.txt`; manifest has no author, bag or location.
- **X6–X7:** YOLO → ready (1/2/1, 2416 bytes). List → 2 exports.

## Lists, states and validations
- Marks: at most 5,000, integer pixel coordinates inside the verified image; the server never clamps. Value always equals the number of marks. Implausible counts still need confirmation (LAB-02).
- Annotation reads follow `egg_count.read`, the paired scope and blind QA; foreign or hidden → 404.
- W72: server paging, newest first; dates are organization-local days (≤ 366); one active export per requester, two per organization; ready archives expire after 7 days (beat `expire_annotation_exports`) and can be regenerated with the same filters; stuck jobs time out (beat `recover_annotation_exports`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost reply on save | explicit retry replays the same command UUID | `annotation-submit.test.tsx` "explicit retry replays the complete annotation command after an ambiguous response" |
| Reload or session check mid-work | photo and marks recovered from the local draft | `annotation-submit.test.tsx` "recovery waits for a pending session check…"; `annotation-draft.test.ts` |
| Draft storage fails | warning that leaving loses the photo | `annotation-submit.test.tsx` "draft storage failure warns…" |
| No upload permission | upload disabled with the reason, nothing authorized | `annotation-submit.test.tsx` "disables photo upload and explains missing upload permission…" |
| Export not ready, expired or failed | 409 codes; W72 offers regenerate | X3; `W72Page.test.tsx` "regenerates an expired archive with the same filters" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/lab/annotation-*.test.ts(x)` (13 files), `use-annotation-draft.test.ts`, `use-annotation-preferences.test.ts` | `cd web && npx vitest run <those paths>` | 93/93 pass |
| Web | `src/lab/W72Page.test.tsx`, `annotation-export-domain.test.ts`, `annotation-export-error.test.ts` | same | 24/24 pass |
| Backend | `test_egg_annotations.py`, `test_annotation_exports.py`, `test_annotation_export_archive.py` | pytest in `wbflows-api-1`, DB `wbf_a` | all pass (264 passed in the 15-file run) |
| E2E | `web/e2e/egg-annotation.spec.ts`, `w-35.spec.ts` exist; not run here | — | — |

## Gaps found in this flow
- **LAB-03-G1:** only the admin can export the training dataset (`egg_annotation.export` in `ADMIN_CODES`, `backend/lab/permissions.py:31-41`); the entomologists who build the dataset get 403 and W72 is hidden for them. Documented as intended (`backend/lab/README.md` "Training dataset exports"). Blocks: no / no. Destination: owner question.
- **LAB-03-G2:** creating an export records a numeric disclosure to the requester for every selected count (`docs/api-conventions.md`, W72). The admin is also the only default holder of `recount.adjudicate`, which a third recount requires (LAB-04). After an export, the admin can no longer claim a third count on those bags (`lab_recount_disclosed`, `backend/lab/independent_qa/selectors.py:130-133`). Blocks integral test: yes if the script exports before LAB-04 on the same bags (run LAB-04 first or use other bags). Production: owner decision. Destination: #431 checklist (script order) + owner question.

## Data left on `wbflows`
- Count 3 with annotation `92d00b51…` on `B-2026W49-0806` by `demo-entomologist`; two verified PNG uploads (one unused, without purpose).
- Exports `279da729…` (COCO) and `2eb00d42…` (YOLO), ready; they expire in 7 days. `demo-admin` now holds a disclosure receipt for that count.

## Questions for the owner
1. Should the entomologist (or a lab lead) be allowed to export the training dataset, or only the admin?
2. Is it acceptable that whoever exports becomes ineligible to recount those bags, given that the admin is today's only third counter and adjudicator?
