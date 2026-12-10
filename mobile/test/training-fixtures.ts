import type { Schemas } from "@wolbachia/api-client";
import { CONTRACT_IDS, captureHandle } from "./support/lifecycle-contract-fixtures.ts";

export function trainingEligibility(): Schemas["EligibilityBundle"] {
  const owner = captureHandle().owner;
  return {
    id: CONTRACT_IDS.history,
    subject_id: owner.userId,
    organization_id: owner.organizationId,
    action: "ovitrap.check",
    center_id: CONTRACT_IDS.center,
    quadrant_id: CONTRACT_IDS.quadrant,
    training_eligible: true,
    requirement_version_id: CONTRACT_IDS.source,
    certification_ids: [CONTRACT_IDS.history],
    training_version_ids: [CONTRACT_IDS.source],
    revocation_ids: [],
    valid_from: "2026-11-01T00:00:00Z",
    valid_until: "2026-11-10T00:00:00Z",
    next_change_at: "2026-11-10T00:00:00Z",
    blockers: [],
    assessment_receipt: CONTRACT_IDS.history,
    center_code: "C-01",
    quadrant_code: "Q-07",
    version: "semantic-version",
  };
}
function place() {
  return {
    center: { id: CONTRACT_IDS.center, code: "C-01", name: "Synthetic center" },
    quadrant: { id: CONTRACT_IDS.quadrant, code: "Q-07" },
  };
}
/** `/me/trainings/` row at full visibility. */
export function trainingCertificate(): Schemas["OwnCertification"] {
  return {
    id: CONTRACT_IDS.history,
    course: { code: "VECTOR-101", name: "Synthetic vector course" },
    ...place(),
    state: "valid",
    valid_from: "2026-11-01T00:00:00Z",
    valid_to: "2026-11-10T00:00:00Z",
    revoked_from: null,
    evidence_count: 1,
  };
}
function evaluationHistory(): Schemas["OwnAttemptHistory"][] {
  return [
    {
      revision: 1,
      observed_at: "2026-11-02T00:00:00Z",
      recorded_at: "2026-11-02T00:00:00Z",
      outcome: "pass",
      corrected: false,
      reason_code: null,
    },
    {
      revision: 2,
      observed_at: "2026-11-03T00:00:00Z",
      recorded_at: "2026-11-03T00:00:00Z",
      outcome: "low",
      corrected: true,
      reason_code: "other",
    },
  ];
}
/** `/me/evaluations/` row at full visibility, voided after a correction. */
export function trainingEvaluation(): Schemas["OwnEvaluation"] {
  return {
    id: CONTRACT_IDS.source,
    rubric: { code: "FIELD-SHEET", name: "Synthetic field sheet" },
    ...place(),
    observed_at: "2026-11-03T00:00:00Z",
    revision: 3,
    voided: true,
    outcome: "low",
    score: "80",
    section_scores: { private: "80" },
    critical_responses: { private: false },
    observations: "Retained improvement feedback",
    evaluator_name: "Synthetic evaluator",
    history: evaluationHistory(),
    void: { reason_code: "other", recorded_at: "2026-11-04T00:00:00Z" },
  };
}
