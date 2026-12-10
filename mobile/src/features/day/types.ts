import type { CenterView } from "../../maps/map-geo.ts";
/** Normalized scheduling task; absent legacy completion remains unknown. */
export interface AssignedTask {
  readonly id: string;
  readonly point_code: string;
  readonly point_id: string;
  readonly courier: string;
  readonly ovitrap_id?: string;
  readonly action: "place" | "check" | "replace" | "relocate" | "remove" | "release";
  readonly date: string;
  readonly risk: "high" | "normal";
  readonly version: string;
  readonly isCompleted?: boolean;
  readonly block_code?: string;
  readonly quadrant_id: string;
  /** Coordinates are joined from the current authorized sampling-point projection (#196/#221). */
  readonly lat?: number;
  readonly lng?: number;
  readonly reference?: string;
  readonly history: readonly { readonly date: string; readonly summary_code: string }[];
}
export interface MapManifest {
  readonly asset_id: string;
  readonly version: string;
  readonly sha256: string;
  readonly size_bytes: number;
  readonly quadrant_id: string;
  readonly licensed: boolean;
}
export interface CachedTask {
  readonly task: AssignedTask;
  readonly isKept: boolean;
  /** Always from the current projection, independently of retained capture context. */
  readonly serverCompletion: boolean | null;
  /** Current nonremoved schedule date, independently of any retained capture context. */
  readonly currentDate?: string | null;
  /** A unique current physical at the current authorized point; display only. */
  readonly ovitrapCode?: string | null;
}
export interface BundleMeta {
  readonly bundle_version: string;
  readonly schema_version: string;
  readonly scope_revision: string;
  readonly next_change_at: string | null;
  readonly map_manifest_ready: boolean;
  /** Initial map view of the courier's center (#462); absent in bundles of older servers. */
  readonly map_view?: CenterView | null;
  readonly fetched_at: string;
  readonly unreadable_rows: number;
}
export interface DayCache {
  readonly tasks: readonly CachedTask[];
  readonly manifests: readonly MapManifest[];
  readonly meta: BundleMeta | null;
}
export interface LocalWork {
  readonly eventId: string;
  readonly origin: "capture" | "legacy" | "unknown";
  readonly pointId: string | null;
  readonly captureDate: string | null;
  readonly action: string;
  readonly taskId: string | null;
  readonly ovitrapId: string | null;
  readonly status: string;
  readonly capturedTime?: string | null;
  readonly result?: { readonly es: string; readonly en: string } | null;
  readonly ovitrapCode?: string | null;
}
export interface LocalWorkOverlay {
  read(): Promise<readonly LocalWork[]>;
}
export interface ProjectionChange {
  readonly sequence: number;
  readonly action: "upsert" | "remove";
  readonly resource_type: string;
  readonly resource_id: string;
  readonly resource_version: string;
  readonly data: unknown;
}
