import type { Schemas } from "@wolbachia/api-client";

export interface RiskPreviewRow {
  block_code: string;
  category: Schemas["CategoryEnum"];
  protocol: string;
}

export interface RiskPreviewError {
  row?: number;
  block_code?: string;
  code: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPreviewRow(value: unknown): value is RiskPreviewRow {
  return (
    isRecord(value) &&
    typeof value["block_code"] === "string" &&
    (value["category"] === "low" ||
      value["category"] === "medium" ||
      value["category"] === "high") &&
    typeof value["protocol"] === "string"
  );
}

function isPreviewError(value: unknown): value is RiskPreviewError {
  return (
    isRecord(value) &&
    typeof value["code"] === "string" &&
    (value["block_code"] === undefined || typeof value["block_code"] === "string") &&
    (value["row"] === undefined ||
      (typeof value["row"] === "number" && Number.isInteger(value["row"]) && value["row"] >= 0))
  );
}

/** JSONField projections are unknown in OpenAPI; reject an incomplete preview before Apply. */
export function riskPreview(preview: Schemas["Import"] | null) {
  const rows: unknown = preview?.preview_rows;
  const errors: unknown = preview?.errors;
  const hasRows = Array.isArray(rows) && rows.every(isPreviewRow);
  const hasErrors = Array.isArray(errors) && errors.every(isPreviewError);
  return {
    rows: hasRows ? rows : [],
    errors: hasErrors ? errors : [],
    isValid: hasRows && hasErrors,
  };
}
