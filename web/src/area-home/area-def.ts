import type { LinkProps } from "@tanstack/react-router";
import type { ApiClient } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import type { Tone } from "../ui/tone";

export type Target = Pick<LinkProps, "to" | "search" | "params">;

/** What every read gets: the client, the abort signal and the active-center filter (or `{}`). */
export interface ReadContext {
  client: ApiClient;
  signal: AbortSignal;
  center: { center?: string };
}

/** A figure from an existing endpoint: a list total, or `null` when the API cannot give it. */
export interface ValueRead {
  /** Unique within the area: the query key. */
  key: string;
  read: (context: ReadContext) => Promise<number | null>;
}

export interface StageDef {
  id: string;
  /** Any of these shows the stage; without them it is hidden and never fetched. */
  permissions: readonly string[];
  labelKey: MessageKey;
  unitKey: MessageKey;
  link: Target;
  value: ValueRead;
  /** Why the figure is "—" when the read answers `null` (e.g. a list without totals). */
  unavailableKey?: MessageKey;
  /** One quiet line under the number: "<label>: <n>". */
  sub?: { labelKey: MessageKey; value: ValueRead };
  /**
   * The exception where it happens; shown only when its figure is above zero. The pill reads
   * "<n> <short>" ("2 rechazados") so it never looks like it contradicts the stage number; the
   * full label is its tooltip.
   */
  badge?: {
    tone: Tone;
    labelKey: MessageKey;
    shortKey: MessageKey;
    link?: Target;
    value: ValueRead;
  };
}

/** One pending row: a human code, its date and the record (or filtered list) it opens. */
export interface InboxRow {
  id: string;
  code: string;
  at?: string;
  link: Target;
}

export interface InboxSource {
  kind: string;
  permissions: readonly string[];
  /** Chip label and direct row action ("Recibir", "Revisar"). */
  actionKey: MessageKey;
  titleKey: MessageKey;
  tone: Tone;
  key: string;
  /** The filtered list behind this kind ("Ver todo" goes to the first readable source's list). */
  viewAll: Target;
  /** The oldest few rows, ordered by the server. */
  read: (context: ReadContext) => Promise<readonly InboxRow[]>;
}

export interface ShortcutDef {
  id: string;
  permissions: readonly string[];
  labelKey: MessageKey;
  descriptionKey?: MessageKey;
  link: Target;
}

/** One area home: the strip, the inbox (when the area has pending reads) and its other screens. */
export interface AreaDef {
  id: string;
  titleKey: MessageKey;
  descriptionKey: MessageKey;
  stripKey: MessageKey;
  stages: readonly StageDef[];
  inbox?: { titleKey: MessageKey; sources: readonly InboxSource[] };
  shortcuts: readonly ShortcutDef[];
}

/** Rows each inbox source asks for: the inbox lists the oldest few and links to the full list. */
export const INBOX_ROWS = 4;
