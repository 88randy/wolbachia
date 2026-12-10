import type { Schemas } from "@wolbachia/api-client";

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
