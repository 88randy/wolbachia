# New issue draft (not published, conditional)

**Condition:** publish only if the owner answers "yes, departure must require an offline map" (GEO-04 owner question). If the answer is no, drop this draft and instead remove the dead manifest path as a backlog cleanup. Flows: [GEO-04](../geo-04-offline-tiles.md) (GEO-04-G1), [FLD-03](../fld-03-day-plan.md) (FLD-03-G1).

**Title:** [Backend/Mobile] Offline map manifest producer for the courier's day

**Why a new issue:** the manifest path is half built and no open issue owns it. #146 covers app updates, not map data; #18 covers server deploy; the tile source itself is an owner decision already recorded (CLAUDE.md lessons).

## 1. Context
- The bootstrap has a `map_manifests` section (`backend/field_sync/producers.py:23`) and a readiness flag `map_manifest_ready` (`:136`).
- No `BundleProducer("map_manifests")` is registered anywhere, so manifests are always empty and `map_manifest_ready` is always false.
- On the phone, manifest coverage (`mobile/src/features/day/map-coverage.ts`, `hasCoverage` at `:47`) is never called: dead code.
- Tiles do work: the phone downloads a static, self-hosted `merida.pmtiles` extract (about 4 MB, ODbL). It is never re-downloaded (GEO-04-G3) and the download cannot resume (GEO-04-G2).
- Because readiness is always false, the organization rule `departure_requires_offline_map` cannot be set to 1 without blocking every departure. The demo keeps it at 0.

## 2. Objective
The server tells each phone which offline map package covers its day, the phone verifies it has it, and the rule "departure requires an offline map" can be turned on.

## 3. Scope and out of scope
In scope:
- A manifest producer that publishes the current extract (URL, version, byte size, hash, covered bounds) for the courier's scope.
- The phone compares the manifest with the stored extract, downloads a new version, and reports coverage for the day's quadrants (`hasCoverage`).
- `map_manifest_ready` true when the stored extract matches the manifest and covers the day.

Out of scope:
- Choosing or hosting the tile source (owner decision; production hosting in #18).
- Download resume (GEO-04-G2), unless trivial.
- Web base map (#18, GEO-01-G1).

## 4. Data model
**[ASSUMPTION]** a small versioned record per organization for the published extract (version, URL, size, hash, bounds), insert-only; or a setting if one extract serves every organization. To decide in planning.

## 5. Contract (API/interfaces)
- Existing bootstrap section `map_manifests` and flag `map_manifest_ready`; no new route for the phone.
- **[ASSUMPTION]** an admin action to publish a new extract version; it may be a management command at first.
- OpenAPI and `packages/api-client` regenerated if the bootstrap schema changes.

## 6. Behaviour
- Offline-first: the phone never waits for the server to start a day if the stored extract already covers it.
- With the rule at 1 and no coverage, the phone explains why departure is blocked and how to get the map (Wi-Fi at the base).
- A new extract version downloads in the background and replaces the old one only after its hash matches.

## 7. Edge cases and errors
- Hash mismatch or partial file: keep the previous extract.
- Quadrant outside the extract bounds: coverage false, with the quadrant named.
- Storage full: explicit error, previous extract kept.

## 8. Acceptance criteria
- [ ] Bootstrap returns a non-empty `map_manifests` for a courier and `map_manifest_ready` reflects the stored extract.
- [ ] Phone tests for coverage, new-version download and hash failure.
- [ ] With `departure_requires_offline_map = 1`, a phone with the extract departs and one without is blocked with a clear message.
- [ ] Device check of first download and airplane mode stays in #431.

## Notes
- Source gaps: GEO-04-G1 (refines FLD-03-G1); related backlog GEO-04-G2, GEO-04-G3.
- Owner questions in GEO-04: does departure require an offline map; who updates the extract.
