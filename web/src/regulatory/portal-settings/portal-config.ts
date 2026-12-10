import { ApiError } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import type { PortalConfiguration } from "../reg-queries";

export type Indicator = PortalConfiguration["indicators"][number];
export type PeriodKind = PortalConfiguration["totals_period"];
export type SuppressionMode = PortalConfiguration["suppression_mode"];
export type Report = Schemas["ReportEnum"];
export type Format = Schemas["FormatsEnum"];
export type Audience = Schemas["AudienceEnum"];
type WriteBody = Schemas["PortalConfigurationWriteRequest"];

export const PORTAL_INDICATORS = [
  "releases_total",
  "quadrants_covered",
  "readings_total",
  "egg_positivity",
  "releases_by_week",
  "coverage",
] as const satisfies readonly Indicator[];

/** The reports of W71: each one needs the indicator of the same name to be on. */
export const PORTAL_REPORTS = ["releases_by_week", "coverage"] as const satisfies readonly Report[];
export const PORTAL_FORMATS = ["csv", "pdf"] as const satisfies readonly Format[];
export const PORTAL_AUDIENCES = ["public", "signed_in"] as const satisfies readonly Audience[];
export const PERIOD_KINDS = [
  "all_time",
  "last_weeks",
  "date_range",
] as const satisfies readonly PeriodKind[];

/** API codes mapped to static i18n keys (keys never concatenate API values). */
export const AUDIENCE_LABEL = {
  public: "regulatory.portal.audiencePublic",
  signed_in: "regulatory.portal.audienceSignedIn",
} as const satisfies Record<Audience, MessageKey>;

export const FORMAT_CHOICE_LABEL = {
  csv: "regulatory.portal.formatCsv",
  pdf: "regulatory.portal.formatPdf",
} as const satisfies Record<Format, MessageKey>;

export const MODE_LABEL = {
  threshold: "regulatory.portal.modeThreshold",
  none: "regulatory.portal.modeNone",
} as const satisfies Record<SuppressionMode, MessageKey>;

export const PERIOD_CHOICE_LABEL = {
  all_time: "regulatory.portal.periodAllTime",
  last_weeks: "regulatory.portal.periodLastWeeks",
  date_range: "regulatory.portal.periodDateRange",
} as const satisfies Record<PeriodKind, MessageKey>;

/** Same default the server gives a new organization. */
const DEFAULT_MIN_CELL = 10;

export interface PeriodDraft {
  kind: PeriodKind;
  weeks: string;
  from: string;
  to: string;
}

export interface DownloadDraft {
  formats: readonly Format[];
  audience: Audience;
}

/** Every field as the form edits it: numbers stay text until they are sent. */
export interface PortalDraft {
  enabled: boolean;
  indicators: readonly Indicator[];
  mode: SuppressionMode;
  minCell: string;
  excludeOpenBlind: boolean;
  ack: boolean;
  totals: PeriodDraft;
  trendsWeeks: string;
  coverage: PeriodDraft;
  /** Only the reports the admin chose to offer. */
  downloads: Readonly<Partial<Record<Report, DownloadDraft>>>;
}

const text = (value: number | string | null) => (value === null ? "" : String(value));

export function toDraft(config: PortalConfiguration): PortalDraft {
  return {
    enabled: config.enabled,
    indicators: config.indicators,
    mode: config.suppression_mode,
    minCell: text(config.min_cell ?? DEFAULT_MIN_CELL),
    excludeOpenBlind: config.exclude_open_blind_counts,
    ack: config.show_everything_ack,
    totals: {
      kind: config.totals_period,
      weeks: text(config.totals_weeks),
      from: text(config.totals_from),
      to: text(config.totals_to),
    },
    trendsWeeks: text(config.trends_weeks),
    coverage: {
      kind: config.coverage_period,
      weeks: text(config.coverage_weeks),
      from: text(config.coverage_from),
      to: text(config.coverage_to),
    },
    downloads: Object.fromEntries(
      config.downloads.map((entry) => [
        entry.report,
        { formats: entry.formats, audience: entry.audience },
      ]),
    ),
  };
}

const DEFAULT_DOWNLOAD: DownloadDraft = { formats: ["csv"], audience: "public" };

export function withIndicator(
  indicators: readonly Indicator[],
  code: Indicator,
  isOn: boolean,
): readonly Indicator[] {
  return isOn ? [...indicators, code] : indicators.filter((item) => item !== code);
}

/** `null` stops offering the report; a change keeps what the admin already chose for it. */
export function withDownload(
  downloads: PortalDraft["downloads"],
  report: Report,
  change: Partial<DownloadDraft> | null,
): PortalDraft["downloads"] {
  const { [report]: current, ...others } = downloads;
  if (change === null) return others;
  return { ...others, [report]: { ...(current ?? DEFAULT_DOWNLOAD), ...change } };
}

/** An empty or non-numeric box is sent as null: the server answers with the coded error. */
function whole(value: string): number | null {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

const orNull = (value: string) => (value === "" ? null : value);

/** Only the fields of the chosen period kind are sent; the others go as null. */
function periodBody(period: PeriodDraft) {
  return {
    kind: period.kind,
    weeks: period.kind === "last_weeks" ? whole(period.weeks) : null,
    from: period.kind === "date_range" ? orNull(period.from) : null,
    to: period.kind === "date_range" ? orNull(period.to) : null,
  };
}

function downloadsBody(draft: PortalDraft): WriteBody["downloads"] {
  return PORTAL_REPORTS.flatMap((report) => {
    const choice = draft.downloads[report];
    if (choice === undefined || !draft.indicators.includes(report)) return [];
    const formats = PORTAL_FORMATS.filter((format) => choice.formats.includes(format));
    return formats.length === 0 ? [] : [{ report, formats, audience: choice.audience }];
  });
}

/** Every field is required by the API (REG-06-G1): unused ones travel as null. */
export function toBody(draft: PortalDraft, revision: number): WriteBody {
  const totals = periodBody(draft.totals);
  const coverage = periodBody(draft.coverage);
  const isThreshold = draft.mode === "threshold";
  return {
    enabled: draft.enabled,
    indicators: PORTAL_INDICATORS.filter((code) => draft.indicators.includes(code)),
    suppression_mode: draft.mode,
    min_cell: isThreshold ? whole(draft.minCell) : null,
    exclude_open_blind_counts: draft.excludeOpenBlind,
    totals_period: totals.kind,
    totals_weeks: totals.weeks,
    totals_from: totals.from,
    totals_to: totals.to,
    trends_weeks: whole(draft.trendsWeeks),
    coverage_period: coverage.kind,
    coverage_weeks: coverage.weeks,
    coverage_from: coverage.from,
    coverage_to: coverage.to,
    downloads: downloadsBody(draft),
    show_everything_ack: !isThreshold && draft.ack,
    expected_revision: revision,
  };
}

export type FieldName =
  | "min_cell"
  | "show_everything_ack"
  | "totals_period"
  | "totals_weeks"
  | "coverage_period"
  | "coverage_weeks"
  | "trends_weeks"
  | "downloads";

export interface Problem {
  key: MessageKey;
  params: Record<string, unknown>;
}

const FIELDS: readonly FieldName[] = [
  "min_cell",
  "show_everything_ack",
  "totals_period",
  "totals_weeks",
  "coverage_period",
  "coverage_weeks",
  "trends_weeks",
  "downloads",
];

function problemOf(field: FieldName, code: string, params: Record<string, unknown>) {
  if (code === "portal_show_everything_ack_required")
    return { key: "regulatory.portal.errorAck", params } as const;
  if (code === "portal_min_cell_invalid")
    return { key: "regulatory.portal.errorMinCell", params } as const;
  if (code === "portal_download_indicator_disabled")
    return { key: "regulatory.portal.errorDownloadIndicator", params } as const;
  if (code !== "portal_period_invalid") return undefined;
  return field.endsWith("_weeks")
    ? ({ key: "regulatory.portal.errorWeeks", params } as const)
    : ({ key: "regulatory.portal.errorPeriod", params } as const);
}

/** The coded 400 of a save, one problem per field the form shows. */
export function fieldProblems(error: unknown): Partial<Record<FieldName, Problem>> {
  if (!(error instanceof ApiError) || error.status !== 400) return {};
  const found: Partial<Record<FieldName, Problem>> = {};
  for (const field of FIELDS) {
    const first = error.envelope?.fields?.[field]?.[0];
    const problem = first === undefined ? undefined : problemOf(field, first.code, first.params);
    if (problem !== undefined) found[field] = problem;
  }
  return found;
}

/** A save made on an old version: the person must reload before editing again. */
export function isConflict(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 409 &&
    error.code === "portal_configuration_conflict"
  );
}
