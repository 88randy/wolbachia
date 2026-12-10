import { isManifestAvailable } from "./assignment-parser.ts";
import { isMapReady } from "../shift-open/domain.ts";
import type { MapPreparation, VerifiedAsset } from "../shift-open/domain.ts";
import type { MapManifest } from "./types.ts";
export interface MapFile {
  readonly fileRef: string;
  readonly quadrantId: string;
  readonly assetId: string;
}
export type MapState =
  { readonly kind: "unavailable" } | { readonly kind: "ready"; readonly files: readonly MapFile[] };
export type MapFileInspector = (
  asset: VerifiedAsset,
) => Promise<{ readonly sha256: string; readonly size: number }>;
interface VerifyInput {
  readonly preparation: MapPreparation | null;
  readonly manifests: readonly MapManifest[];
  readonly inspect: MapFileInspector;
}
/** A kept older version (update not verified yet) is checked against its own recorded hash. */
function expectedOf(file: VerifiedAsset, manifest: MapManifest): readonly [string, number] {
  return file.sha256 ? [file.sha256, file.size] : [manifest.sha256, manifest.size_bytes];
}
async function verifyAsset(input: VerifyInput, manifest: MapManifest): Promise<MapFile | null> {
  const file = input.preparation?.verifiedAssets.find((asset) => asset.id === manifest.asset_id);
  if (!manifest.licensed || !file || !file.fileRef.startsWith("file:///")) return null;
  if (!input.preparation?.coverage.includes(manifest.quadrant_id)) return null;
  try {
    const actual = await input.inspect(file);
    const [sha256, size] = expectedOf(file, manifest);
    if (actual.sha256 !== sha256 || actual.size !== size) return null;
    return { fileRef: file.fileRef, quadrantId: manifest.quadrant_id, assetId: manifest.asset_id };
  } catch {
    return null;
  } // Missing/unreadable/corrupt files make the list the safe alternative.
}
/** Reverify disk files before mounting the renderer, including after a cold start or retry. */
export async function verifyMap(input: VerifyInput): Promise<MapState> {
  const available = input.manifests.filter(isManifestAvailable);
  if (!isMapReady(input.preparation) || available.length === 0) return { kind: "unavailable" };
  const files: MapFile[] = [];
  for (const manifest of available) {
    const file = await verifyAsset(input, manifest);
    if (file !== null) files.push(file);
  }
  return files.length === 0 ? { kind: "unavailable" } : { kind: "ready", files };
}
export function hasCoverage(quadrantId: string, map: MapState): boolean {
  return map.kind === "ready" && map.files.some((file) => file.quadrantId === quadrantId);
}
