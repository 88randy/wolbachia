import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";

export type LarvalWrite = Schemas["SurveyWriteRequest"];

/** What the form holds: every count is text until it is checked and sent. */
export interface LarvalDraft {
  quadrant: string;
  surveyedOn: string;
  species: string;
  housesInspected: string;
  housesPositive: string;
  containersInspected: string;
  containersPositive: string;
  totalPupae: string;
  housesPositivePupae: string;
}

export type DraftField = keyof LarvalDraft;
export type DraftErrors = Partial<Record<DraftField, MessageKey>>;

export const EMPTY_DRAFT: LarvalDraft = {
  quadrant: "",
  surveyedOn: "",
  species: "",
  housesInspected: "",
  housesPositive: "",
  containersInspected: "",
  containersPositive: "",
  totalPupae: "",
  housesPositivePupae: "",
};

export const COUNT_FIELDS = [
  "housesInspected",
  "housesPositive",
  "containersInspected",
  "containersPositive",
  "totalPupae",
  "housesPositivePupae",
] as const satisfies readonly DraftField[];

const WHOLE_NUMBER = /^\d{1,9}$/;

function countOf(draft: LarvalDraft, field: (typeof COUNT_FIELDS)[number]): number {
  return Number(draft[field].trim());
}

function requiredErrors(draft: LarvalDraft): DraftErrors {
  const errors: DraftErrors = {};
  for (const field of ["quadrant", "surveyedOn", "species"] as const)
    if (draft[field] === "") errors[field] = "larval.form.required";
  for (const field of COUNT_FIELDS)
    if (!WHOLE_NUMBER.test(draft[field].trim())) errors[field] = "larval.form.wholeNumber";
  return errors;
}

/** The same relations the server enforces; it stays the authority and repeats them. */
function relationErrors(draft: LarvalDraft, known: DraftErrors): DraftErrors {
  const errors: DraftErrors = {};
  const isOk = (field: (typeof COUNT_FIELDS)[number]) => known[field] === undefined;
  const exceeds = (field: (typeof COUNT_FIELDS)[number], limit: (typeof COUNT_FIELDS)[number]) => {
    if (isOk(field) && isOk(limit) && countOf(draft, field) > countOf(draft, limit))
      errors[field] = "larval.form.exceedsInspected";
  };
  exceeds("housesPositive", "housesInspected");
  exceeds("containersPositive", "containersInspected");
  exceeds("housesPositivePupae", "housesInspected");
  if (isOk("totalPupae") && isOk("housesPositivePupae"))
    if (countOf(draft, "totalPupae") < countOf(draft, "housesPositivePupae"))
      errors.totalPupae = "larval.form.pupaeBelowHouses";
  return errors;
}

export function draftErrors(draft: LarvalDraft): DraftErrors {
  const known = requiredErrors(draft);
  return { ...relationErrors(draft, known), ...known };
}

/** Only call it with a draft that has no errors. */
export function toWriteRequest(draft: LarvalDraft, protocol: string): LarvalWrite {
  return {
    quadrant: draft.quadrant,
    surveyed_on: draft.surveyedOn,
    species: draft.species,
    protocol,
    houses_inspected: countOf(draft, "housesInspected"),
    houses_positive: countOf(draft, "housesPositive"),
    containers_inspected: countOf(draft, "containersInspected"),
    containers_positive: countOf(draft, "containersPositive"),
    total_pupae: countOf(draft, "totalPupae"),
    houses_positive_pupae: countOf(draft, "housesPositivePupae"),
  };
}
