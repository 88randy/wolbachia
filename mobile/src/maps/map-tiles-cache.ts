import { Directory, File, FileMode, Paths } from "expo-file-system";
import type { Bounds } from "./map-geo.ts";
import type { LocalMapFile, MapFileSystem } from "./map-install.ts";

const PMTILES_HEADER_BYTES = 127;

function mapsDir(): Directory {
  return new Directory(Paths.document, "maps");
}
function localFile(file: File): LocalMapFile {
  return { name: file.name, uri: file.uri, size: file.size };
}
function completeFiles(): readonly LocalMapFile[] {
  const dir = mapsDir();
  if (!dir.exists) return [];
  return dir
    .list()
    .filter((entry): entry is File => entry instanceof File && entry.name.endsWith(".pmtiles"))
    .map(localFile);
}

/** The `maps/` directory of downloaded extracts; `sha256` is the caller's verifier (#461). */
export function createMapFileSystem(sha256: (uri: string) => Promise<string>): MapFileSystem {
  return {
    list: completeFiles,
    freeBytes: () => Paths.availableDiskSpace,
    async download(url, partName) {
      const dir = mapsDir();
      dir.create({ idempotent: true, intermediates: true });
      const part = new File(dir, partName);
      return localFile(await File.downloadFileAsync(url, part, { idempotent: true }));
    },
    sha256,
    async promote(partName, name) {
      const target = new File(mapsDir(), name);
      await new File(mapsDir(), partName).move(target, { overwrite: true });
      return localFile(target);
    },
    remove(name) {
      const file = new File(mapsDir(), name);
      if (file.exists) file.delete();
    },
  };
}

/** The newest complete extract on the phone (the renderer works offline with it). */
export function cachedTilesUri(): string | null {
  const [newest] = [...completeFiles()].sort((a, b) =>
    b.name.localeCompare(a.name, "en", { numeric: true }),
  );
  return newest?.uri ?? null;
}

/** Bounds from the PMTiles v3 header of the cached extract: the empty-map view (#461). */
export function cachedTilesBounds(): Bounds | null {
  const uri = cachedTilesUri();
  if (uri === null) return null;
  try {
    const handle = new File(uri).open(FileMode.ReadOnly);
    try {
      const header = handle.readBytesSync(PMTILES_HEADER_BYTES);
      const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
      const edge = (offset: number) => view.getInt32(offset, true) / 10_000_000;
      return [edge(102), edge(106), edge(110), edge(114)];
    } finally {
      handle.close();
    }
  } catch {
    return null;
  }
}
