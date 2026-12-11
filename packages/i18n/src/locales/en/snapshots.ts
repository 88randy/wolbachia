/** English messages of the `snapshots` area: exactly the keys of `../es-MX/snapshots.ts`. */
import type { snapshots as source } from "../es-MX/snapshots.ts";

export const snapshots: Record<keyof typeof source, string> = {
  "snapshots.list.title": "Frozen figures",
  "snapshots.list.description":
    "An immutable weekly photograph of a figure. Freezing again adds a revision and keeps the earlier ones.",
  "snapshots.list.freeze": "Freeze figure",
  "snapshots.filter.metric": "Figure",
  "snapshots.filter.center": "Center",
  "snapshots.filter.quadrant": "Quadrant",
  "snapshots.filter.epiYear": "Epidemiological year",
  "snapshots.filter.epiWeek": "Epidemiological week",
  "snapshots.column.week": "Week",
  "snapshots.column.metric": "Figure",
  "snapshots.column.area": "Area",
  "snapshots.column.value": "Value",
  "snapshots.column.revision": "Revision",
  "snapshots.column.status": "Status",
  "snapshots.area.organization": "Whole organization",
  "snapshots.value.pending": "Pending",
  "snapshots.status.complete": "Complete",
  "snapshots.status.partial": "Partial",
  "snapshots.reason.protocolNotVerified":
    "The formula of this figure is not verified yet, so no number is shown.",
  "snapshots.quickView.kind": "Frozen figure",
  "snapshots.quickView.protocol": "Protocol",
  "snapshots.quickView.cutoff": "Data cutoff",
  "snapshots.quickView.frozenBy": "Frozen by",
  "snapshots.quickView.reason": "Reason for no value",
  "snapshots.quickView.numerator": "Numerator",
  "snapshots.quickView.denominator": "Denominator",
  "snapshots.quickView.excluded": "Excluded",
  "snapshots.quickView.sources": "See the records of that week",
  "snapshots.quickView.sourcesNote":
    "The records show as they are today; the frozen figure keeps those of the cutoff.",
  "snapshots.form.title": "Freeze figure",
  "snapshots.form.description":
    "Calculates the figure with today's data and stores it. If one already exists for that week and area, the next revision is added.",
  "snapshots.form.metric": "Figure",
  "snapshots.form.metricPlaceholder": "Choose a figure",
  "snapshots.form.epiYear": "Epidemiological year",
  "snapshots.form.epiWeek": "Epidemiological week",
  "snapshots.form.center": "Center",
  "snapshots.form.quadrant": "Quadrant",
  "snapshots.form.allQuadrants": "Whole center",
  "snapshots.form.required": "This field is required.",
  "snapshots.form.invalidYear": "Enter a four-digit year.",
  "snapshots.form.invalidWeek": "Enter a week from 1 to 53.",
  "snapshots.form.saved": "Figure frozen: revision {revision}.",
  "snapshots.form.busy":
    "Someone else is changing the organization settings. Your input is still here: try again in a few seconds.",
  "snapshots.form.invalidWeekForYear": "That week does not exist in that year.",
};
