import type { PortalConfiguration } from "../reg-queries";

/** A saved configuration (revision 3) for the tests of the REG-06 form. */
export const CONFIG: PortalConfiguration = {
  enabled: true,
  indicators: ["releases_total", "releases_by_week", "coverage"],
  suppression_mode: "threshold",
  min_cell: 10,
  exclude_open_blind_counts: true,
  totals_period: "all_time",
  totals_weeks: null,
  totals_from: null,
  totals_to: null,
  trends_weeks: null,
  coverage_period: "all_time",
  coverage_weeks: null,
  coverage_from: null,
  coverage_to: null,
  downloads: [{ report: "releases_by_week", formats: ["csv"], audience: "public" }],
  show_everything_ack: false,
  revision: 3,
  author_name: "Ana Pérez",
  created_at: "2026-12-01T16:00:00Z",
};
