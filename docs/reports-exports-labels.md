# Reports, exports and labels audit (#121, B-25)

## Audit before implementation

GitHub issue #121 and its comments were read on 2026-12-01. This delivery is a
bounded label slice, **Refs #121**, not completion of the report/export epic.

| Criterion | Existing behavior | Gap before this delivery |
| --- | --- | --- |
| Backend exports | `privacy/exports.py` and `/export/`: CSV/XLSX for releases, readings and lab results, with `ExportLog` | No registered CSV/PDF/preview renderers; legacy `file_format`, not `format`; limit 20,000 instead of 10,000 |
| Async exports | Annotation dataset exports have their own private archive lifecycle | No general `ExportJob`, 202 boundary, progress, retry, report download or notification |
| Regulatory reports | UIEB shipment source snapshots retain cutoff, hash and linked revisions | No E-Ov2 or Annex VI template/preview/PDF, official artifact history or correction propagation |
| Personal-data transfer | Legacy RFC column/omission note and canonical `privacy.selectors.can_transfer_rfc` exist | Legacy export resolver still needs current transfer permission, purpose and exact-context reconciliation; numeric lab exports need independent-QA disclosure reconciliation |
| Spreadsheet safety | Legacy CSV neutralizes formula-leading text | Populated authorization/formula regression coverage remains part of the export slice |
| Five label identities | Canonical ASCII grammar in `ovitraps/qr.py`; all five domain models have human codes | No backend label PDFs |
| Ovitrap registration | Existing mint/unplaced pool returns human codes and physical UUIDs | Existing JSON pool is not a PDF renderer |
| Label dimensions | W19 `design/web/source/B10-Etiquetas.dc.html` defines all five sizes and minimum 7 pt | No measured server artifact or QR round-trip test |
| Organization branding | Organization name, sanitized PNG `logo_content` and `label_phone` exist | Not rendered into label PDFs |
| Label authorization | Domain selectors enforce existing paired scopes | No dedicated five label permissions |
| Print/reprint history | No receipt model or history route | Missing immutable authored print receipt and current authorization on reprint |

## Selected design and implementation plan

Use one focused `reporting` app for synchronous labels and immutable print
receipts. Reuse domain selectors for each independent read and label action;
sample authority covers both retained scope and the actual source. The ovitrap
route and QR use its physical `client_uuid`, never its internal database key.

Render PDF/QR bytes in memory, then revalidate actor and organization authority
before recording the receipt and delivering bytes. Waiting actor locks precede
the organization arbiter; reads never use NOWAIT. No storage, SMTP, production
signing or asynchronous transport is introduced. A receipt records generated
bytes, not proof that a physical printer completed a print.

The renderer uses the W19 dimensions, human codes, organization branding/phone
and actual supplied facts. It never prints a person's identity, RFC, credentials,
coordinates or a field egg-count box. Oversized content fails with a coded
validation response instead of clipping an identity or printing below 7 pt.

- Implement real PDF negotiation, five resource-specific authorization paths,
  immutable receipt migration and paged print history.
- Verify physical PDF dimensions, 7 pt minimum, actual QR decode from rasterized
  pages, label/letter pagination and branding using synthetic data.
- Verify current read/label action intersection, foreign organization and scope
  isolation, permission loss during render, reprint audit and bounded queries.
- Regenerate OpenAPI/client twice; run backend checks and pre-commit; obtain
  risk-based code/security review and publish the authorized PR without merging.

## Dependencies and assumptions

ReportLab 5.1.2 is the new runtime dependency: it supplies vector PDFs and QR
generation together. Pillow was already installed but does not generate QR.
Do not add a second QR runtime or handwrite a PDF/QR encoder. Compatibility with
Python 3.13 and installation/API references were checked against
[PyPI](https://pypi.org/project/reportlab/5.1.2/),
[official installation documentation](https://docs.reportlab.com/install/open_source_installation/)
and the [official QR implementation](https://hg.reportlab.com/hg-public/reportlab/file/tip/src/reportlab/graphics/barcode/qr.py).

pypdfium2 5.15.2 (BSD-3-Clause or Apache-2.0, no Python dependencies; it bundles PDFium) and
zxing-cpp 3.2.0.post1 (Apache-2.0) are development-only verification dependencies: PDF
measurement/rasterization/text extraction and an independent QR decoder; `types-reportlab`
supplies the type stubs. PyMuPDF was dropped: it is AGPL-3.0 or commercial and pulled
onnxruntime and other packages into the dev image and CI. See
[pypdfium2](https://pypi.org/project/pypdfium2/) and [zxing-cpp](https://pypi.org/project/zxing-cpp/).

[ASSUMPTION] `paper=label|letter` names the two W19 printing modes; the API did
not previously define their wire values. `w19-v1` identifies this server label
template. New label permissions are initially seeded to admin only; other roles
require explicit delegation. Existing mint permissions remain unchanged.

## Remaining #121 work

- Done for the W57 datasets (decisions 212, 213): 10,000/10,001 row boundary, idempotent
  `ExportJob`, 24 h private artifacts, current authority at run and download, expiry tests
  (`backend/tests/test_export_jobs_121.py`). Still open: completion notifications and the
  PDF/preview renderers.
- Done (#457): `ReportRevision` history (`GET|POST /export-jobs/{id}/revisions/`), artifact preview (`GET /export-jobs/{id}/preview/`, `/preview-pdf/`, generic table, no legal edition) and `export.ready`/`export.failed` notices (decision 214). `MetricSnapshot` (`GET|POST /metric-snapshots/`, decision 223) is also done; still open: the legal editions below and approved scientific fixtures (owner source).
- Verified E-Ov2 and Annex VI editions/templates, official export endpoints,
  frozen source/rule/template versions and original/revised artifact history.
- Canonical RFC transfer checks and omission notes on populated export rows,
  independent-QA numeric disclosure, CSV injection and per-export-type scope
  tests with bounded queries.
- Physical printer/scanner qualification at actual size; software raster decode
  does not establish printer, adhesive or field-device performance.
- Full W19 form fidelity: this slice prints identity, branding and Bag boolean
  observations. The illustrated Bag handwriting grid and richer lot, device and
  sample metadata require a separately reviewed, authorized field mapping.
- Pre-placement PDF printing for the unplaced ovitrap registry. These routes
  address actual domain records with real scope; an unplaced registry row has
  no center/quadrant context to borrow or infer.
