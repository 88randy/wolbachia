import type { IncidentState } from "../incidents/types.ts";
import type { ChecklistCatalog } from "../shift-open/domain.ts";
import type { ChangeDraft } from "./domain.ts";

/**
 * An unsent report begun before this change is not about this breakdown, and its time cannot be
 * changed: the courier sends it from "Reportar problema" first, or chooses "Ahora no".
 */
export function isOlderReport(state: IncidentState | null, startedAt: string | undefined): boolean {
  const report = state?.draft;
  return (
    startedAt !== undefined &&
    report?.kind === "report" &&
    state?.event === null &&
    report.deviceTime < startedAt
  );
}

/** A report can travel with the change once it has a type, a description and its evidence minimum. */
export function isReportComplete(state: IncidentState | null, startedAt?: string): boolean {
  const report = state?.draft;
  return (
    state !== null &&
    report?.kind === "report" &&
    report.type !== null &&
    report.description.trim() !== "" &&
    !isOlderReport(state, startedAt) &&
    state.ready &&
    !state.evidencePending &&
    state.event === null
  );
}

/** Why saving must wait for the breakdown report, as an i18n key; undefined when it need not. */
export function reportBlocker(input: {
  readonly draft: ChangeDraft | null;
  readonly catalog: ChecklistCatalog | null;
  readonly state: IncidentState | null;
}):
  | "motoChange.error.catalog"
  | "motoChange.incident.older"
  | "motoChange.incident.incomplete"
  | undefined {
  const { draft, catalog, state } = input;
  if (draft?.reportIncident !== true) return undefined;
  const from = catalog?.motorcycles?.find((item) => item.code === draft.fromCode);
  if (from?.id === undefined) return "motoChange.error.catalog";
  if (isOlderReport(state, draft.startedAt)) return "motoChange.incident.older";
  return isReportComplete(state, draft.startedAt) ? undefined : "motoChange.incident.incomplete";
}
