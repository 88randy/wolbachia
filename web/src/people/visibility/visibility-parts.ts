import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";

export type Visibility = Schemas["VisibilityRead"];
export type VisibilityKind = Schemas["ItemKindEnum"];
export type VisibilityLevel = Schemas["LevelEnum"];

export const LEVELS = [
  "full",
  "outcome_only",
  "selected",
] as const satisfies readonly VisibilityLevel[];

/** Every part the API can name for a training or an evaluation rubric (one label each). */
const PART_CODES = [
  "validity",
  "course_name",
  "state",
  "evidence_summary",
  "outcome",
  "score",
  "section_scores",
  "critical_responses",
  "observations",
  "evaluator",
  "history",
] as const;
export type PartCode = (typeof PART_CODES)[number];

interface Labels {
  label: MessageKey;
  hint: MessageKey;
}

export const LEVEL_LABELS = {
  full: { label: "trainings.visibility.levelFull", hint: "trainings.visibility.levelFullHint" },
  outcome_only: {
    label: "trainings.visibility.levelOutcomeOnly",
    hint: "trainings.visibility.levelOutcomeOnlyHint",
  },
  selected: {
    label: "trainings.visibility.levelSelected",
    hint: "trainings.visibility.levelSelectedHint",
  },
} as const satisfies Record<VisibilityLevel, Labels>;

interface PartLabels extends Labels {
  /** Made-up example value for the preview. */
  sample: MessageKey;
}

export const PART_LABELS = {
  validity: {
    label: "trainings.visibility.partValidity",
    hint: "trainings.visibility.partValidityHint",
    sample: "trainings.visibility.sampleValidity",
  },
  course_name: {
    label: "trainings.visibility.partCourseName",
    hint: "trainings.visibility.partCourseNameHint",
    sample: "trainings.visibility.sampleCourseName",
  },
  state: {
    label: "trainings.visibility.partState",
    hint: "trainings.visibility.partStateHint",
    sample: "trainings.visibility.sampleState",
  },
  evidence_summary: {
    label: "trainings.visibility.partEvidenceSummary",
    hint: "trainings.visibility.partEvidenceSummaryHint",
    sample: "trainings.visibility.sampleEvidenceSummary",
  },
  outcome: {
    label: "trainings.visibility.partOutcome",
    hint: "trainings.visibility.partOutcomeHint",
    sample: "trainings.visibility.sampleOutcome",
  },
  score: {
    label: "trainings.visibility.partScore",
    hint: "trainings.visibility.partScoreHint",
    sample: "trainings.visibility.sampleScore",
  },
  section_scores: {
    label: "trainings.visibility.partSectionScores",
    hint: "trainings.visibility.partSectionScoresHint",
    sample: "trainings.visibility.sampleSectionScores",
  },
  critical_responses: {
    label: "trainings.visibility.partCriticalResponses",
    hint: "trainings.visibility.partCriticalResponsesHint",
    sample: "trainings.visibility.sampleCriticalResponses",
  },
  observations: {
    label: "trainings.visibility.partObservations",
    hint: "trainings.visibility.partObservationsHint",
    sample: "trainings.visibility.sampleObservations",
  },
  evaluator: {
    label: "trainings.visibility.partEvaluator",
    hint: "trainings.visibility.partEvaluatorHint",
    sample: "trainings.visibility.sampleEvaluator",
  },
  history: {
    label: "trainings.visibility.partHistory",
    hint: "trainings.visibility.partHistoryHint",
    sample: "trainings.visibility.sampleHistory",
  },
} as const satisfies Record<PartCode, PartLabels>;

function isPartCode(value: unknown): value is PartCode {
  return PART_CODES.some((code) => code === value);
}

/** The known part codes of a server list (history rows type `parts` loosely). */
export function knownParts(values: unknown): PartCode[] {
  const list: unknown[] = Array.isArray(values) ? values : [];
  return list.filter(isPartCode);
}

interface Shown {
  level: VisibilityLevel;
  /** Parts the manager ticked; the always-visible ones are implied. */
  selected: readonly PartCode[];
  available: readonly PartCode[];
  always: readonly PartCode[];
}

/** The parts a person would see, in the order of the item's own parts. */
export function shownParts({ level, selected, available, always }: Shown): PartCode[] {
  if (level === "full") return [...available];
  return available.filter(
    (part) => always.includes(part) || (level === "selected" && selected.includes(part)),
  );
}
