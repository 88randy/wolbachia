import { useState } from "react";
import {
  capturePages,
  type CapturePage,
  currentPage,
  detailPages,
  isPageDone,
  pageNumber,
} from "./capture-pages.ts";
import { nextCheckStep, NO_PADDLE_FINDINGS } from "./domain.ts";
import type { CaptureProps } from "./model.ts";
import type { Draft, Step } from "./types.ts";

const PLACE_NEXT: Partial<Record<Step, Step>> = { point: "details", details: "prepare" };

/** Where "Atrás" goes from each step, by capture mode. */
function backSteps(draft: Draft): Record<string, Step> {
  if (draft.mode === "place") return { details: "point", prepare: "details", confirm: "prepare" };
  return {
    paddle: "finding",
    eggs: "paddle",
    details: draft.paddlePresent ? "eggs" : "paddle",
    confirm: NO_PADDLE_FINDINGS.includes(draft.finding) ? "finding" : "details",
  };
}

function nextStep(draft: Draft): Step {
  return draft.mode === "place" ? (PLACE_NEXT[draft.step] ?? "confirm") : nextCheckStep(draft);
}

function flowView(draft: Draft, page: CapturePage) {
  const pages = capturePages(draft);
  return {
    page,
    number: pageNumber(draft, page),
    total: pages.length,
    isFirst: pages[0] === page,
    isLast: page === "confirm",
    isDone: isPageDone(draft, page),
  };
}

/**
 * Walks the pages of a capture. The big choices (finding, paddle, eggs) move on by themselves; the
 * "details" step is split in small pages with a local position, and every move is saved first.
 */
export function useCaptureFlow({ model, draft }: CaptureProps) {
  const [detailIndex, setDetailIndex] = useState(0);
  const lastDetail = detailPages(draft).length - 1;
  const saveStep = (step: Step) => {
    void model.run(() => model.service.update({ step }, draft.eventId), { eventId: draft.eventId });
  };
  const next = () => {
    if (draft.step === "details" && detailIndex < lastDetail) {
      setDetailIndex(detailIndex + 1);
      return;
    }
    saveStep(nextStep(draft));
    setDetailIndex(0);
  };
  const back = () => {
    if (draft.step === "details" && detailIndex > 0) {
      setDetailIndex(detailIndex - 1);
      return;
    }
    const target = backSteps(draft)[draft.step];
    if (target === undefined) return;
    setDetailIndex(target === "details" ? Math.max(lastDetail, 0) : 0);
    saveStep(target);
  };
  return { ...flowView(draft, currentPage(draft, detailIndex)), next, back };
}
