import type { Figure } from "./figure-query";

/** Source lists a figure may open; anything else from the API is shown as plain text. */
export const SOURCE_ENDPOINTS = [
  "/api/v1/schedule/",
  "/api/v1/shifts/",
  "/api/v1/incidents/",
  "/api/v1/fuel-loads/",
] as const;
export type SourceEndpoint = (typeof SOURCE_ENDPOINTS)[number];

export const isSourceEndpoint = (value: string | undefined): value is SourceEndpoint =>
  SOURCE_ENDPOINTS.some((endpoint) => endpoint === value);

export type FigureTarget =
  | { kind: "samples"; filters: Record<string, string> }
  | { kind: "sources"; search: Record<string, string> };

/** Where a figure's exact `link_filters` lead; `null` when nothing is listed behind it. */
export function figureTarget(
  endpoint: string | null | undefined,
  filters: Readonly<Record<string, string>> | undefined,
): FigureTarget | null {
  if (!filters || Object.keys(filters).length === 0) return null;
  if (endpoint === "/api/v1/wolbachia-samples/")
    return { kind: "samples", filters: { ...filters } };
  if (!isSourceEndpoint(endpoint ?? undefined)) return null;
  return { kind: "sources", search: { ...filters, endpoint: endpoint ?? "" } };
}

export type FigurePart = "value" | "numerator" | "denominator";

/** Each part of a figure has its own source: numerator, denominator and the value itself. */
export function partTarget(figure: Figure, part: FigurePart): FigureTarget | null {
  if (part === "numerator")
    return figureTarget(
      figure.source_endpoint,
      figure.numerator_link_filters ?? figure.link_filters,
    );
  if (part === "denominator")
    return figureTarget(
      figure.denominator_source_endpoint ?? figure.source_endpoint,
      figure.denominator_link_filters ?? figure.link_filters,
    );
  return figureTarget(figure.source_endpoint, figure.link_filters);
}
