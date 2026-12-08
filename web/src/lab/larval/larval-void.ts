import type { VoidInfo } from "../../void";
import type { LarvalSurvey } from "./larval-query";

/**
 * A voided survey shows its reason; the survey record does not carry who voided it or when
 * (backend gap), so the author reads as an unnamed team member and the time is left out.
 */
export function larvalVoidInfo(row: LarvalSurvey, unknownAuthor: string): VoidInfo | null {
  if (!row.is_voided) return null;
  return { reason: row.void_reason ?? "", author: unknownAuthor };
}
