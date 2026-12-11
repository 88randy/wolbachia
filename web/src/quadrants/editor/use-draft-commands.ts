import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../ui/toast-context";
import type { Draft, DraftShape, HistoryAction } from "./editor-draft";
import { EMPTY_DRAFT, patchShape, removeShapes } from "./editor-draft";

interface DraftSession {
  present: () => Draft;
  apply: (action: HistoryAction) => void;
  record: (next: Draft, mode: "commit" | "replace") => void;
}

function useUndoToast(apply: DraftSession["apply"]) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useCallback(
    (message: string) => {
      showToast({
        message,
        tone: "info",
        action: {
          label: t("mapEditor.action.undoStep"),
          onAction: () => {
            apply({ type: "undo" });
          },
        },
      });
    },
    [apply, showToast, t],
  );
}

/** Removing a drawn shape or the whole draft: both can be taken back with "undo". */
function useRemovals({ present, apply }: DraftSession) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const toastWithUndo = useUndoToast(apply);
  const removeShape = useCallback(
    (key: string, withUndo = true) => {
      const shape = present().shapes.find((item) => item.key === key);
      if (!shape) return;
      if (shape.saved) {
        // Nothing saved is ever deleted: it is retired from its record with a reason.
        showToast({ message: t("mapEditor.delete.saved"), tone: "warning" });
        return;
      }
      apply({ type: "commit", next: removeShapes(present(), new Set([key])) });
      if (withUndo) toastWithUndo(t("mapEditor.delete.done"));
    },
    [apply, present, showToast, t, toastWithUndo],
  );
  const discardAll = useCallback(() => {
    if (!present().shapes.length) return;
    apply({ type: "commit", next: EMPTY_DRAFT });
    toastWithUndo(t("mapEditor.discard.done"));
  }, [apply, present, t, toastWithUndo]);
  return { removeShape, discardAll };
}

/** Put a saved shape back where it was, or change its code or center. */
function useShapeEdits({ present, apply, record }: DraftSession) {
  const revertShape = useCallback(
    (key: string) => {
      const shape = present().shapes.find((item) => item.key === key);
      if (!shape?.saved) return;
      apply({
        type: "commit",
        next: patchShape(present(), key, { geometry: shape.saved.original }),
      });
    },
    [apply, present],
  );
  const updateShape = useCallback(
    (key: string, patch: Partial<Pick<DraftShape, "code" | "centerId">>) => {
      record(patchShape(present(), key, patch), "replace");
    },
    [present, record],
  );
  return { revertShape, updateShape };
}

/** Remove, revert, discard and rename draft shapes; removals offer an undo toast. */
export function useDraftCommands(session: DraftSession) {
  return { ...useRemovals(session), ...useShapeEdits(session) };
}
