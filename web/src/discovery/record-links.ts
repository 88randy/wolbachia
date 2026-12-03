import type { LinkProps } from "@tanstack/react-router";
import type { RecordType } from "./discovery-query";

type Target = Pick<LinkProps, "to" | "params">;

/**
 * The record page of each type, `null` when it has none (its history is W4). A `Record` over
 * every `RecordType`, so a type added to the API fails the typecheck until it is placed here.
 */
const RECORD_PATHS: Record<RecordType, LinkProps["to"] | null> = {
  incident: "/incidents/$code",
  motorcycle: "/fleet/motorcycles/$code",
  quadrant: "/quadrants/$code/versions",
  shift: "/operations/shifts/$code",
  lot: "/inventory/lots/$code",
  supply: "/inventory/supplies/$code",
  location: "/inventory/locations/$code",
  transfer: "/inventory/transfers/$code",
  discrepancy: "/inventory/discrepancies/$code",
  permit: "/releases/permits/$code",
  release: "/releases/records/$code",
  pcr: "/lab/pcr/$code",
  center: "/settings/organization/centers/$code",
  // A point's page also needs its quadrant's code, which a search hit does not carry.
  sampling_point: null,
  shipment: null,
  sample: null,
  bag: null,
};

/** The screen that already shows a record of this type, when there is one. */
export function ownScreen(type: RecordType, code: string): Target | null {
  const to = RECORD_PATHS[type];
  return to === null ? null : { to, params: { code } };
}

/** W4: the universal history of any record. */
export function historyScreen(type: RecordType, code: string): Target {
  return { to: "/records/$recordType/$code", params: { recordType: type, code } };
}

/** Where a click on a search hit goes: its own screen, or its history when it has none. */
export function openRecord(type: RecordType, code: string): Target {
  return ownScreen(type, code) ?? historyScreen(type, code);
}
