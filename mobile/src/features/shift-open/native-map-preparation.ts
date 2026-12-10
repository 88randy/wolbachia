import type { SqlExecutor } from "../../db/sql.ts";
import { createMapFileSystem } from "../../maps/map-tiles-cache.ts";
import { inspectMapFile } from "../day/inspect-map-file.ts";
import type { MapPreparationSource } from "./domain.ts";
import { createMapPreparation } from "./map-preparation.ts";

/** One map source for the shift gate and the day map: same files, same verification (#461). */
export function createNativeMapPreparation(
  db: SqlExecutor,
  getOrigin: () => string | null,
): MapPreparationSource {
  const sha256 = async (uri: string) =>
    (await inspectMapFile({ id: uri, fileRef: uri, size: 0 })).sha256;
  return createMapPreparation({ db, getOrigin, files: createMapFileSystem(sha256) });
}
