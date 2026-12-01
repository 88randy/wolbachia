import type { IncidentState } from "../incidents/types.ts";

/** A report can travel with the change once it has a type, a description and its evidence minimum. */
export function isReportComplete(state: IncidentState | null): boolean {
  const report = state?.draft;
  return (
    state !== null &&
    report?.kind === "report" &&
    report.type !== null &&
    report.description.trim() !== "" &&
    state.ready &&
    !state.evidencePending &&
    state.event === null
  );
}
