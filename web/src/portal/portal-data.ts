import { useQuery } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import { useApiClient } from "../api/ApiClientProvider";

/** The four numbers of the home, by the indicator code the admin switches on. */
export const SUMMARY_CODES = [
  "releases_total",
  "quadrants_covered",
  "readings_total",
  "egg_positivity",
] as const;
export type SummaryCode = (typeof SUMMARY_CODES)[number];

export type PeriodKind = "all_time" | "last_weeks" | "date_range";

/** The window a figure covers; `from`/`to` are calendar days, null when the window is open. */
export interface PortalPeriodData {
  kind: PeriodKind;
  from: string | null;
  to: string | null;
}

export interface PortalHomeData {
  organization: { name: string; slug: string; logoUrl: string | null };
  enabled: readonly string[];
  cutoff: string | null;
  period: PortalPeriodData;
  policy: string;
  values: Readonly<Record<string, number | null>>;
  suppressed: Readonly<Record<string, boolean>>;
}

export interface WeekRow {
  weekStart: string;
  releases: number | null;
  quantity: number | null;
  suppressed: boolean;
}

export interface PortalTrendsData {
  cutoff: string | null;
  period: PortalPeriodData;
  weeks: readonly WeekRow[];
}

export interface Polygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface Zone {
  code: string;
  releases: number | null;
  suppressed: boolean;
  geometry: Polygon;
}

export interface PortalMapData {
  cutoff: string | null;
  period: PortalPeriodData;
  zones: readonly Zone[];
}

type Json = Record<string, unknown>;

const asRecord = (value: unknown): Json =>
  typeof value === "object" && value !== null ? (value as Json) : {};
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string | null => (typeof value === "string" ? value : null);
const asNumber = (value: unknown): number | null => (typeof value === "number" ? value : null);

const PERIOD_KINDS: readonly PeriodKind[] = ["all_time", "last_weeks", "date_range"];

/** An older or partial payload reads as the whole history, which is what it always meant. */
export function readPeriod(raw: unknown): PortalPeriodData {
  const period = asRecord(raw);
  const kind = PERIOD_KINDS.find((item) => item === period["kind"]);
  return { kind: kind ?? "all_time", from: asText(period["from"]), to: asText(period["to"]) };
}

export function readHome(raw: unknown): PortalHomeData {
  const body = asRecord(raw);
  const organization = asRecord(body["organization"]);
  const indicators = asRecord(body["indicators"]);
  const values = asRecord(indicators["values"]);
  return {
    organization: {
      name: asText(organization["name"]) ?? "",
      slug: asText(organization["slug"]) ?? "",
      logoUrl: asText(organization["logo_url"]),
    },
    enabled: asArray(body["enabled_indicators"]).filter(
      (item): item is string => typeof item === "string",
    ),
    cutoff: asText(indicators["cutoff"]),
    period: readPeriod(indicators["period"]),
    policy: asText(body["suppression_policy_version"]) ?? "",
    values: Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, typeof value === "number" ? value : null]),
    ),
    suppressed: Object.fromEntries(
      Object.entries(asRecord(indicators["suppressed"])).map(([key, value]) => [
        key,
        value === true,
      ]),
    ),
  };
}

function sumCounts(left: number | null, right: unknown): number | null {
  return left === null || typeof right !== "number" ? null : left + right;
}

function mergeWeek(current: WeekRow, row: Json): WeekRow {
  const suppressed = current.suppressed || row["suppressed"] === true;
  return {
    weekStart: current.weekStart,
    releases: suppressed ? null : sumCounts(current.releases, row["releases"]),
    quantity: suppressed ? null : sumCounts(current.quantity, row["quantity"]),
    suppressed,
  };
}

/** The API groups by week and zone; a hidden child keeps the whole displayed week hidden. */
export function readTrends(raw: unknown): PortalTrendsData {
  const body = asRecord(raw);
  const byWeek = new Map<string, WeekRow>();
  for (const item of asArray(body["rows"])) {
    const row = asRecord(item);
    const weekStart = asText(row["week_start"]);
    if (weekStart === null) continue;
    const current = byWeek.get(weekStart) ?? {
      weekStart,
      releases: 0,
      quantity: 0,
      suppressed: false,
    };
    byWeek.set(weekStart, mergeWeek(current, row));
  }
  return {
    cutoff: asText(body["cutoff"]),
    period: readPeriod(body["period"]),
    weeks: [...byWeek.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart)),
  };
}

export function readMap(raw: unknown): PortalMapData {
  const body = asRecord(raw);
  const zones = asArray(body["areas"]).flatMap((item) => {
    const area = asRecord(item);
    const geometry = asRecord(area["geometry"]);
    const code = asText(area["area_code"]);
    if (code === null || geometry["type"] !== "Polygon") return [];
    return [
      {
        code,
        releases: area["suppressed"] === true ? null : asNumber(area["releases"]),
        suppressed: area["suppressed"] === true,
        geometry: geometry as unknown as Polygon,
      },
    ];
  });
  return { cutoff: asText(body["cutoff"]), period: readPeriod(body["period"]), zones };
}

/** The portal answers 404 when it is off or the address is wrong: that is its own state. */
export function isPortalMissing(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

const ONE_MINUTE_MS = 60_000;

/**
 * Each portal query is keyed by its public API path first: that is what keeps it (and only it)
 * across sign in and sign out (`session/public-api.ts`).
 */
const PORTAL_HOME = "/api/v1/portal/{org_slug}/";
const PORTAL_TRENDS = "/api/v1/portal/{org_slug}/releases-by-week/";
const PORTAL_MAP = "/api/v1/portal/{org_slug}/coverage/";

const PORTAL_DOWNLOADS = "/api/v1/portal/{org_slug}/downloads/";

/**
 * W71: the reports this caller may download. Unlike the figures, the answer depends on the
 * session (`signed_in` unlocks the sign-in-only reports and the API access section), so its key
 * is not a public API path: a sign in or sign out drops it and it is read again.
 */
export function usePortalDownloads(slug: string) {
  const client = useApiClient();
  return useQuery({
    queryKey: ["portal-downloads", slug],
    staleTime: ONE_MINUTE_MS,
    retry: false,
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET(PORTAL_DOWNLOADS, {
          params: { path: { org_slug: slug } },
          signal,
        }),
      ),
  });
}

export function usePortalHome(slug: string) {
  const client = useApiClient();
  return useQuery({
    queryKey: [PORTAL_HOME, slug],
    staleTime: ONE_MINUTE_MS,
    retry: false,
    queryFn: async ({ signal }) =>
      readHome(
        unwrap(
          await client.GET(PORTAL_HOME, {
            params: { path: { org_slug: slug } },
            signal,
          }),
        ),
      ),
  });
}

export function usePortalTrends(slug: string) {
  const client = useApiClient();
  return useQuery({
    queryKey: [PORTAL_TRENDS, slug],
    staleTime: ONE_MINUTE_MS,
    retry: false,
    queryFn: async ({ signal }) =>
      readTrends(
        unwrap(
          await client.GET(PORTAL_TRENDS, {
            params: { path: { org_slug: slug } },
            signal,
          }),
        ),
      ),
  });
}

export function usePortalMap(slug: string) {
  const client = useApiClient();
  return useQuery({
    queryKey: [PORTAL_MAP, slug],
    staleTime: ONE_MINUTE_MS,
    retry: false,
    queryFn: async ({ signal }) =>
      readMap(
        unwrap(
          await client.GET(PORTAL_MAP, {
            params: { path: { org_slug: slug } },
            signal,
          }),
        ),
      ),
  });
}
