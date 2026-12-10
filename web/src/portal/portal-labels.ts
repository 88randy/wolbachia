import type { Schemas } from "@wolbachia/api-client";

type Report = Schemas["ReportEnum"];
type Format = Schemas["FormatsEnum"];
type PeriodKind = Schemas["PortalPeriodKindEnum"];

/** API codes of #459 mapped to static i18n keys (keys never concatenate API values). */
export const REPORT_LABEL = {
  releases_by_week: "portal.downloads.reportReleasesByWeek",
  coverage: "portal.downloads.reportCoverage",
} as const satisfies Record<Report, string>;

export const FORMAT_LABEL = {
  csv: "portal.downloads.formatCsv",
  pdf: "portal.downloads.formatPdf",
} as const satisfies Record<Format, string>;

export const PERIOD_LABEL = {
  all_time: "portal.period.allTime",
  last_weeks: "portal.period.lastWeeks",
  date_range: "portal.period.dateRange",
} as const satisfies Record<PeriodKind, string>;
