import type { MessageKey } from "@wolbachia/i18n";
import type { DraftKind } from "./types.ts";

export const KIND_LABEL: Readonly<Record<DraftKind, MessageKey>> = {
  shiftOpen: "mobile.drafts.kindShiftOpen",
  ovitrap: "mobile.drafts.kindOvitrap",
  lifecycle: "mobile.drafts.kindLifecycle",
  supplyReceipt: "mobile.drafts.kindSupplyReceipt",
  fuel: "mobile.drafts.kindFuel",
  incident: "mobile.drafts.kindIncident",
  release: "mobile.drafts.kindRelease",
  sample: "mobile.drafts.kindSample",
};
