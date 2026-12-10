import type { SqlExecutor } from "../../db/sql.ts";
import {
  installExtract,
  localName,
  MapInstallError,
  verifiedFile,
} from "../../maps/map-install.ts";
import type { LocalMapFile, MapFileSystem } from "../../maps/map-install.ts";
import { isManifestAvailable, parseManifest } from "../day/assignment-parser.ts";
import { hasCoverage } from "../day/map-coverage.ts";
import type { MapManifest } from "../day/types.ts";
import type { MapPreparation, MapPreparationSource, VerifiedAsset } from "./domain.ts";
import { UNAVAILABLE_MAP } from "./domain.ts";

/** What the phone knows about the day: stored manifests, the day's quadrants and their codes. */
export interface MapCoverageFacts {
  readonly manifests: readonly MapManifest[];
  /** Quadrants of the assigned tasks; when empty, every quadrant with a manifest row. */
  readonly dayQuadrants: readonly string[];
  readonly quadrantCodes: Readonly<Record<string, string>>;
}
interface PreparationDeps {
  readonly getOrigin: () => string | null;
  readonly readFacts: () => Promise<MapCoverageFacts>;
  readonly files: MapFileSystem;
}
const LICENSED = "licensed";

/** Identity of the stored manifests; a ready preparation of another identity is stale. */
export function manifestVersion(manifests: readonly MapManifest[]): string {
  return manifests
    .filter(isManifestAvailable)
    .map((row) => `${row.quadrant_id}:${row.asset_id}@${row.version}:${row.sha256}`)
    .sort()
    .join("|");
}

/** A previous verified file still on disk with its recorded hash keeps rendering (update failed). */
async function previousFile(
  deps: PreparationDeps,
  previous: MapPreparation | null | undefined,
  assetId: string,
): Promise<VerifiedAsset | null> {
  const kept = previous?.verifiedAssets.find((asset) => asset.id === assetId);
  if (!kept?.sha256) return null;
  const file = deps.files.list().find((entry) => entry.uri === kept.fileRef);
  if (!file || file.size !== kept.size) return null;
  return (await deps.files.sha256(file.uri).catch(() => "")) === kept.sha256 ? kept : null;
}

/** The exact file of a manifest: on disk and verified, else downloaded, verified and swapped in. */
async function exactFile(
  deps: PreparationDeps,
  manifest: MapManifest,
): Promise<{ file: LocalMapFile | null; error: string | null }> {
  const local = await verifiedFile(deps.files, manifest);
  if (local !== null) return { file: local, error: null }; // offline-first: no network needed
  const origin = deps.getOrigin();
  if (origin === null) return { file: null, error: "no_server" };
  try {
    return { file: await installExtract(deps.files, origin, manifest), error: null };
  } catch (error) {
    return {
      file: null,
      error: error instanceof MapInstallError ? error.code : "map_download_failed",
    };
  }
}

interface UsedFile {
  readonly file: VerifiedAsset;
  readonly isExact: boolean;
}
interface Obtained {
  readonly used: ReadonlyMap<string, UsedFile>;
  readonly error: string | null;
}

/** One exact file per extract version; a failed update falls back to the kept verified file. */
async function obtainFiles(
  deps: PreparationDeps,
  rows: readonly MapManifest[],
  previous: MapPreparation | null | undefined,
): Promise<Obtained> {
  const used = new Map<string, UsedFile>();
  let error: string | null = null;
  for (const row of new Map(rows.map((entry) => [localName(entry), entry])).values()) {
    const exact = await exactFile(deps, row);
    error = exact.error ?? error;
    const file: VerifiedAsset | null = exact.file
      ? { id: row.asset_id, fileRef: exact.file.uri, size: exact.file.size, sha256: row.sha256 }
      : await previousFile(deps, previous, row.asset_id);
    if (file !== null) used.set(row.asset_id, { file, isExact: exact.file !== null });
  }
  return { used, error };
}

/** An exact file covers its manifest rows; a kept older file only what it covered before. */
function coveredQuadrants(
  {
    required,
    rows,
  }: { readonly required: readonly string[]; readonly rows: readonly MapManifest[] },
  obtained: Obtained,
  previous: MapPreparation | null | undefined,
): string[] {
  const files = rows.flatMap((row) => {
    const entry = obtained.used.get(row.asset_id);
    const isCovering = entry?.isExact || Boolean(previous?.coverage.includes(row.quadrant_id));
    return entry && isCovering
      ? [{ fileRef: entry.file.fileRef, quadrantId: row.quadrant_id, assetId: row.asset_id }]
      : [];
  });
  return required.filter((quadrant) => hasCoverage(quadrant, { kind: "ready", files }));
}

function preparationOf(
  facts: MapCoverageFacts,
  coverage: { readonly required: readonly string[]; readonly covered: readonly string[] },
  obtained: Obtained,
): MapPreparation {
  const missing = coverage.required.filter((quadrant) => !coverage.covered.includes(quadrant));
  const isReady = coverage.required.length > 0 && missing.length === 0;
  const files = [...obtained.used.values()].map((entry) => entry.file);
  return {
    status: isReady ? "ready" : "failed",
    version: manifestVersion(facts.manifests) || null,
    requiredCoverage: coverage.required,
    coverage: coverage.covered,
    assets: files.map((file) => ({
      id: file.id,
      license: LICENSED,
      size: file.size,
      ...(file.sha256 === undefined ? {} : { sha256: file.sha256 }),
    })),
    verifiedAssets: files,
    progress: 100,
    error: isReady ? null : (obtained.error ?? "map_coverage_missing"),
    missing: missing.map((quadrant) => facts.quadrantCodes[quadrant] ?? quadrant),
  };
}

/**
 * Ready only when every day quadrant has a manifest row whose exact file is present and verified
 * (size and SHA-256). If a newer version cannot be obtained, the previously verified file of that
 * extract keeps covering the quadrants it covered (#461).
 */
export async function prepareMaps(
  deps: PreparationDeps,
  publish: (progress: MapPreparation) => Promise<void>,
  previous?: MapPreparation | null,
): Promise<MapPreparation> {
  const facts = await deps.readFacts();
  const byQuadrant = new Map(facts.manifests.map((row) => [row.quadrant_id, row]));
  const dayQuadrants = facts.dayQuadrants.length > 0 ? facts.dayQuadrants : [...byQuadrant.keys()];
  const required = [...new Set(dayQuadrants)];
  const rows = required
    .map((quadrant) => byQuadrant.get(quadrant))
    .filter((row): row is MapManifest => row !== undefined && isManifestAvailable(row));
  await publish({
    ...(previous ?? UNAVAILABLE_MAP),
    status: "preparing",
    progress: 10,
    error: null,
  });
  const obtained = await obtainFiles(deps, rows, previous);
  const covered = coveredQuadrants({ required, rows }, obtained, previous);
  return preparationOf(facts, { required, covered }, obtained);
}

function readText(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === "string" ? value : "";
}

/** Reads the stored day projections; no network. */
export async function readMapCoverageFacts(db: SqlExecutor): Promise<MapCoverageFacts> {
  const [manifests, tasks, quadrants] = await Promise.all([
    db.query("SELECT payload FROM day_map_manifest WHERE removed=0"),
    db.query(
      "SELECT DISTINCT json_extract(payload,'$.quadrant_id') AS quadrant_id FROM day_assignment WHERE removed=0",
    ),
    db.query(
      "SELECT id, json_extract(body,'$.code') AS code FROM lifecycle_courier_projection WHERE kind='quadrant'",
    ),
  ]);
  return {
    manifests: manifests
      .map((row) => parseManifest(JSON.parse(readText(row, "payload")) as unknown))
      .filter((row): row is MapManifest => row !== null),
    dayQuadrants: tasks.map((row) => readText(row, "quadrant_id")).filter(Boolean),
    quadrantCodes: Object.fromEntries(
      quadrants.map((row) => [readText(row, "id"), readText(row, "code")]),
    ),
  };
}

/** Prepares the offline map for the shift gate and the day map from the stored manifests. */
export function createMapPreparation(
  deps: Omit<PreparationDeps, "readFacts"> & { readonly db: SqlExecutor },
): MapPreparationSource {
  const prepared = { ...deps, readFacts: () => readMapCoverageFacts(deps.db) };
  return { prepare: (publish, previous) => prepareMaps(prepared, publish, previous) };
}
