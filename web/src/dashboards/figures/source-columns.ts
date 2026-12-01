import type { MessageKey } from "@wolbachia/i18n";
import type { SourceEndpoint } from "./figure-link";

export type CellKind = "text" | "date" | "datetime" | "number" | "state";
export interface SourceColumn {
  label: MessageKey;
  kind: CellKind;
}

/** Columns of the minimal source facts each list exposes in dashboard mode. */
export const SOURCE_COLUMNS: Readonly<Record<SourceEndpoint, readonly SourceColumn[]>> = {
  "/api/v1/schedule/": [
    { label: "figures.sources.code", kind: "text" },
    { label: "figures.sources.date", kind: "date" },
    { label: "figures.sources.status", kind: "state" },
  ],
  "/api/v1/shifts/": [
    { label: "figures.sources.code", kind: "text" },
    { label: "figures.sources.km", kind: "number" },
  ],
  "/api/v1/incidents/": [
    { label: "figures.sources.code", kind: "text" },
    { label: "figures.sources.status", kind: "state" },
  ],
  "/api/v1/fuel-loads/": [
    { label: "figures.sources.captured", kind: "datetime" },
    { label: "figures.sources.litres", kind: "number" },
    { label: "figures.sources.odometer", kind: "number" },
  ],
};

export const STATE_LABELS: Readonly<Record<string, MessageKey>> = {
  done: "figures.sources.done",
  pending: "figures.sources.pending",
  open: "figures.sources.open",
  closed: "figures.sources.closed",
};
