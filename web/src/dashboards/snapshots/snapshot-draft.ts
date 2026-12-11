import type { MessageKey } from "@wolbachia/i18n";
import type { FreezeRequest, SnapshotMetric } from "./snapshot-query";
import { isSnapshotMetric } from "./snapshot-query";

/** What the form holds: the year and week are text until they are checked and sent. */
export interface SnapshotDraft {
  metric: string;
  epiYear: string;
  epiWeek: string;
  center: string;
  quadrant: string;
}

export type DraftField = keyof SnapshotDraft;
export type DraftErrors = Partial<Record<DraftField, MessageKey>>;

export const EMPTY_DRAFT: SnapshotDraft = {
  metric: "",
  epiYear: "",
  epiWeek: "",
  center: "",
  quadrant: "",
};

const YEAR = /^\d{4}$/;
const WEEK = /^\d{1,2}$/;
const MAX_WEEK = 53;

/** The same bounds the server enforces; it stays the authority and repeats them. */
export function draftErrors(draft: SnapshotDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!isSnapshotMetric(draft.metric)) errors.metric = "snapshots.form.required";
  if (draft.epiYear.trim() === "") errors.epiYear = "snapshots.form.required";
  else if (!YEAR.test(draft.epiYear.trim())) errors.epiYear = "snapshots.form.invalidYear";
  const week = draft.epiWeek.trim();
  if (week === "") errors.epiWeek = "snapshots.form.required";
  else if (!WEEK.test(week) || Number(week) < 1 || Number(week) > MAX_WEEK)
    errors.epiWeek = "snapshots.form.invalidWeek";
  return errors;
}

/** Only valid drafts reach here; an empty area is sent as null (the whole organization). */
export function toFreezeRequest(draft: SnapshotDraft): FreezeRequest {
  return {
    metric: draft.metric as SnapshotMetric,
    center: draft.center === "" ? null : draft.center,
    quadrant: draft.quadrant === "" ? null : draft.quadrant,
    epi_year: Number(draft.epiYear.trim()),
    epi_week: Number(draft.epiWeek.trim()),
  };
}
