/** One exact map file named by a manifest row: `<code>.pmtiles` at `version`, `size_bytes`, `sha256`. */
export interface ExtractRef {
  readonly asset_id: string;
  readonly version: string;
  readonly sha256: string;
  readonly size_bytes: number;
}
export interface LocalMapFile {
  readonly name: string;
  readonly uri: string;
  readonly size: number;
}
/** Native file operations of the `maps/` directory; node tests use an in-memory fake. */
export interface MapFileSystem {
  /** Complete files only (`*.pmtiles`, never `*.part`). */
  list(): readonly LocalMapFile[];
  freeBytes(): number;
  /** Downloads to `partName` (replacing a stale part) and returns what was written. */
  download(url: string, partName: string): Promise<LocalMapFile>;
  sha256(uri: string): Promise<string>;
  /** Renames a verified part into place. */
  promote(partName: string, name: string): Promise<LocalMapFile>;
  remove(name: string): void;
}
export type MapInstallCode = "map_verification_failed" | "map_storage_full" | "map_download_failed";
export class MapInstallError extends Error {
  readonly code: MapInstallCode;
  constructor(code: MapInstallCode) {
    super(code);
    this.code = code;
  }
}
function extractCode(ref: ExtractRef): string {
  return ref.asset_id.replace(/\.pmtiles$/, "");
}
export function localName(ref: ExtractRef): string {
  return `${extractCode(ref)}-${ref.version}.pmtiles`;
}
/** Public map data (no session); `sha256` picks the exact bytes (#461). */
export function tilesUrl(origin: string, ref: ExtractRef): string {
  const path = `${encodeURIComponent(extractCode(ref))}/${encodeURIComponent(ref.version)}`;
  return `${origin}/api/v1/map-tiles/${path}.pmtiles?sha256=${ref.sha256}`;
}
/** The exact local file of `ref`, re-verified by size and SHA-256; null when absent or different. */
export async function verifiedFile(
  fs: MapFileSystem,
  ref: ExtractRef,
): Promise<LocalMapFile | null> {
  const file = fs.list().find((entry) => entry.name === localName(ref));
  if (file === undefined || file.size !== ref.size_bytes) return null;
  try {
    return (await fs.sha256(file.uri)) === ref.sha256 ? file : null;
  } catch {
    return null; // An unreadable file is a missing one.
  }
}
/**
 * Downloads to `.part`, verifies size and hash, then renames. Only after that are older versions
 * of the same extract removed: a failure always keeps the previous file (a cache, not a record).
 */
export async function installExtract(
  fs: MapFileSystem,
  origin: string,
  ref: ExtractRef,
): Promise<LocalMapFile> {
  const name = localName(ref);
  const part = `${name}.part`;
  if (fs.freeBytes() < ref.size_bytes) throw new MapInstallError("map_storage_full");
  let downloaded: LocalMapFile;
  try {
    downloaded = await fs.download(tilesUrl(origin, ref), part);
  } catch {
    fs.remove(part);
    throw new MapInstallError("map_download_failed");
  }
  const isExact =
    downloaded.size === ref.size_bytes &&
    (await fs.sha256(downloaded.uri).catch(() => "")) === ref.sha256;
  if (!isExact) {
    fs.remove(part);
    throw new MapInstallError("map_verification_failed");
  }
  const file = await fs.promote(part, name);
  const sameExtract = new RegExp(
    `^${extractCode(ref).replace(/[^a-z0-9]/g, "\\$&")}-\\d+\\.pmtiles$`,
  );
  for (const old of fs.list())
    if (old.name !== name && sameExtract.test(old.name)) fs.remove(old.name);
  return file;
}
