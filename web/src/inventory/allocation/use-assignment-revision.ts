import { useEffect, useState } from "react";
import type { Schemas } from "@wolbachia/api-client";
import type { AssignmentDraft } from "./use-assignment-draft";
import type { IntentResult } from "./allocation-intent";
import { changedAssignmentLines, hydrateAssignment } from "./assignment-revision";
import type { Assignment } from "./assignment-revision";

interface Context {
  saved: Assignment | null;
  lots: readonly Schemas["Lot"][] | undefined;
  draft: AssignmentDraft;
  result: IntentResult | undefined;
}

function isConfirmedSave(saved: Assignment, result: IntentResult | undefined) {
  if (result?.kind !== "assign" && result?.kind !== "revise") return false;
  return result.assignment.id === saved.id && result.assignment.revision === saved.revision;
}

function useAcceptedAssignment(context: Context) {
  const [accepted, setAccepted] = useState<Assignment | null>(null);
  const { saved, lots, draft, result } = context;
  useEffect(() => {
    if (!saved || !lots) return;
    if (
      accepted?.id === saved.id &&
      (accepted.revision >= saved.revision || (draft.hasEdits && !isConfirmedSave(saved, result)))
    )
      return;
    setAccepted(saved);
    hydrateAssignment(saved, lots, draft);
  }, [saved, lots, draft, accepted, result]);
  return { accepted, setAccepted };
}

/** A dirty draft pins its reviewed revision until an explicit choice accepts the newer save. */
export function useAssignmentRevision(context: Context) {
  const { saved, lots, draft } = context;
  const { accepted, setAccepted } = useAcceptedAssignment(context);
  const hasConflict =
    !!saved &&
    !!accepted &&
    saved.id === accepted.id &&
    saved.revision > accepted.revision &&
    draft.hasEdits;
  const choose = (shouldLoad: boolean) => {
    if (!saved || !lots) return;
    setAccepted(saved);
    if (shouldLoad) hydrateAssignment(saved, lots, draft);
  };
  return {
    accepted,
    hasConflict,
    changes: hasConflict ? changedAssignmentLines(accepted, saved) : [],
    keepDraft: () => {
      choose(false);
    },
    loadSaved: () => {
      choose(true);
    },
  };
}
