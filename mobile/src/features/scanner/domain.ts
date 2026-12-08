import { parseQr } from "../ovitrap-check/domain.ts";
import type { QrKind } from "../ovitrap-check/types.ts";
import { normalizeLabelCode } from "../ovitrap-check/label-pool.ts";
import type { ScannerResource } from "./resource-source.ts";

const HUMAN_CODE_MAX_LENGTH = 50;

export type ScannerError =
  | "invalid"
  | "version"
  | "kind"
  | "unavailable"
  | "retired"
  | "duplicate"
  | "storage"
  | "catalog"
  | "labelUsed"
  | "labelUnknown"
  | "labelOwn"
  | "bagCode"
  | "bagUsed"
  | "sampleBurned";
export type ScannerResult =
  | { readonly resource: ScannerResource; readonly manualCapture: boolean }
  | { readonly error: ScannerError };
export interface ScannerInput {
  readonly value: string;
  readonly isManual: boolean;
  readonly expected?: QrKind;
  /**
   * Placing or replacing a trap: the label becomes the identity of the new trap in that draft
   * instead of opening a capture.
   */
  readonly bindsLabel?: "place" | "replace";
}

/** A QR identity is never authority. Only an unambiguous current local projection may route. */
export function resolveScanner(
  input: ScannerInput,
  resources: readonly ScannerResource[],
): ScannerResult {
  if (input.isManual) return resolveManual(input, resources);
  const parsed = parseQr(input.value);
  if (!parsed) return { error: invalidQrReason(input.value) };
  if (input.expected && input.expected !== parsed.kind) return { error: "kind" };
  return chooseResource(
    resources.filter(
      (resource) => resource.kind === parsed.kind && resource.id.toLowerCase() === parsed.id,
    ),
    false,
  );
}
function resolveManual(input: ScannerInput, resources: readonly ScannerResource[]): ScannerResult {
  const code = input.value.trim();
  if (!code || Array.from(code).length > HUMAN_CODE_MAX_LENGTH || /[\p{Cc}\p{Cs}]/u.test(code))
    return { error: "invalid" };
  return chooseResource(
    resources.filter(
      (resource) =>
        (resource.code === code ||
          isSameLotCode(resource, code) ||
          isSameShortCode(resource.shortCode, code)) &&
        (!input.expected || resource.kind === input.expected),
    ),
    true,
  );
}
/**
 * A typed lot code ignores case (`l-12` is `L-12`). Two downloaded lots that differ only by case
 * both match, so the lookup stays ambiguous and unavailable instead of picking one.
 */
function isSameLotCode(resource: ScannerResource, typed: string): boolean {
  return (
    resource.kind === "lot" &&
    !!resource.code &&
    resource.code.toUpperCase() === typed.toUpperCase()
  );
}
/** `ovt1`, `OVT-01` and `OVT-0001` are the same printed label. */
function isSameShortCode(shortCode: string | null | undefined, typed: string): boolean {
  const normalized = normalizeLabelCode(typed);
  return normalized !== null && !!shortCode && normalizeLabelCode(shortCode) === normalized;
}
function chooseResource(
  matches: readonly ScannerResource[],
  manualCapture: boolean,
): ScannerResult {
  const resource = matches.length === 1 ? matches[0] : undefined;
  if (!resource) return { error: "unavailable" };
  return resource.isRetired ? { error: "retired" } : { resource, manualCapture };
}
function invalidQrReason(value: string): ScannerError {
  const parts = /^wbf:([^:]+):([^:]+):([^:]+)$/.exec(value);
  if (!parts || /[^\x20-\x7e]/.test(value)) return "invalid";
  if (parts[1] !== "1") return "version";
  return ["lot", "ovitrap", "bag", "release-device", "sample"].includes(parts[2] ?? "")
    ? "invalid"
    : "kind";
}
