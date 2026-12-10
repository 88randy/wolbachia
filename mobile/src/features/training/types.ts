import type { Schemas } from "@wolbachia/api-client";
import type { SqlStatement } from "../../db/sql.ts";

export type Eligibility = Schemas["EligibilityBundle"];

export type OwnPlace = Schemas["OwnPlace"];
/** The caller's own certificate as projected by the item's visibility (optional keys may be absent). */
export type Certification = Schemas["OwnCertification"];
/** The caller's own evaluation; raw section scores and critical responses are never kept. */
export type EvaluationFeedback = Omit<
  Schemas["OwnEvaluation"],
  "section_scores" | "critical_responses"
>;
export interface TrainingRecords {
  readonly certificates: readonly Certification[];
  readonly evaluations: readonly EvaluationFeedback[];
  readonly hasMoreCertificates: boolean;
  readonly hasMoreEvaluations: boolean;
  readonly fetchedAt: string;
}
export interface TrainingSource {
  readonly eligibility: readonly Eligibility[];
  readonly records: TrainingRecords | null;
  readonly guard: SqlStatement;
}
export class TrainingUnavailable extends Error {}
