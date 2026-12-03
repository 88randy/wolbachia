import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { Cluster } from "../../components/kit/Cluster";
import { InlineNotice } from "../../ui/InlineNotice";
import { AssignmentRevisionNotice } from "./AssignmentRevisionNotice";
import { CommandFeedback } from "./CommandFeedback";
import { hasStockFailure } from "./assignment-stock-failure";
import type { AssignmentPanelState } from "./use-assignment-panel";

const NOTES: Partial<Record<NonNullable<AssignmentPanelState["status"]>, MessageKey>> = {
  cancelled: "allocation.delivery.cancelledNote",
  released: "allocation.delivery.releasedNote",
  received: "allocation.delivery.receivedNote",
};

function successKey(panel: AssignmentPanelState): MessageKey {
  const kind = panel.command.result?.kind;
  if (kind === "release") return "allocation.assignment.released";
  if (kind === "revise") return "allocation.delivery.revised";
  return "allocation.assignment.created";
}

/** The state notes of the delivery: one per condition, never repeated per line. */
function notesOf(panel: AssignmentPanelState): MessageKey[] {
  const notes: MessageKey[] = [];
  const state = panel.status ? NOTES[panel.status] : undefined;
  if (state) notes.push(state);
  if (panel.saved && panel.isEditable && panel.mode === "phone")
    notes.push("allocation.delivery.phoneMode");
  return notes;
}

function StateNotes({ panel }: { panel: AssignmentPanelState }) {
  const { t } = useTranslation();
  const pendingPhone =
    panel.status === "released" && panel.saved?.lifecycle?.signature?.state === "pending_phone";
  return (
    <>
      {notesOf(panel).map((note) => (
        <InlineNotice key={note} tone="info">
          {t(note)}
        </InlineNotice>
      ))}
      {pendingPhone && (
        <InlineNotice tone="warning">{t("allocation.delivery.pendingPhone")}</InlineNotice>
      )}
    </>
  );
}

/** Above the form sections: whose delivery it is, its state, notes and the last command result. */
export function AssignmentNotices(props: { panel: AssignmentPanelState; title: string }) {
  const { panel } = props;
  const inlineFailure = panel.draft.lines.some((line) =>
    hasStockFailure(panel.command.stockFailure, line),
  );
  return (
    <>
      <Cluster gap="sm">
        <h2 className="m-0 text-sm leading-6 font-semibold text-ink">{props.title}</h2>
        {panel.status && <StatusBadge domain="delivery" state={panel.status} />}
      </Cluster>
      <StateNotes panel={panel} />
      <AssignmentRevisionNotice panel={panel} />
      {!panel.revision.hasConflict && (
        <CommandFeedback
          command={panel.command}
          successKey={successKey(panel)}
          hasInlineFailure={inlineFailure}
        />
      )}
    </>
  );
}
