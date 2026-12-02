import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { Timeline } from "../components/kit/Timeline";
import type { TimelineEntry } from "../components/kit/Timeline";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFormatNumber } from "../format/use-formatters";
import { ShiftDecisionMetadata } from "./ShiftDecisionMetadata";
import type { ShiftDetail } from "./shift-validation";

interface Formatters {
  t: (key: MessageKey) => string;
  format: ReturnType<typeof useFormatDateTime>;
  number: ReturnType<typeof useFormatNumber>;
}

function lifecycle(shift: ShiftDetail, { t, format }: Formatters): TimelineEntry[] {
  const opened = {
    id: "opened",
    title: t("shift.field.opened"),
    dateTime: shift.opened_at_device,
    when: format(shift.opened_at_device),
    detail: shift.open_note || undefined,
    tone: "info" as const,
  };
  if (!shift.closed_at_device) return [opened];
  const closed = {
    id: "closed",
    title: t("shift.field.closed"),
    dateTime: shift.closed_at_device,
    when: format(shift.closed_at_device),
    detail: shift.close_note || undefined,
  };
  return [opened, closed];
}

type Decision = Schemas["ShiftDecision"];

function decisionEntry(decision: Decision, { t, format }: Formatters): TimelineEntry {
  return {
    id: decision.id,
    title: t(decision.kind === "approve" ? "shift.status.approved" : "shift.status.observed"),
    dateTime: decision.created_at,
    when: format(decision.created_at),
    tone: decision.kind === "approve" ? "success" : "critical",
    detail: (
      <>
        {decision.reason}
        <ShiftDecisionMetadata decision={decision} />
      </>
    ),
  };
}

/** The courier's answers to an observation follow it on the same rail (issue 444). */
function replyEntries(decision: Decision, { t, format, number }: Formatters): TimelineEntry[] {
  return decision.replies.map((reply) => ({
    id: reply.id,
    title: t("shift.reply.title"),
    dateTime: reply.server_received_at,
    when: format(reply.server_received_at),
    tone: "info",
    detail: (
      <>
        {reply.note}
        {reply.evidence_ids.length > 0 && (
          <span className="block text-caption">
            {t("shift.reply.evidence")}: {number(reply.evidence_ids.length)}
          </span>
        )}
      </>
    ),
  }));
}

/** Opening, closing, every validation decision and the courier's replies, oldest first. */
export function ShiftTimeline({ shift }: { shift: ShiftDetail }) {
  const { t } = useTranslation();
  const formatters = { t, format: useFormatDateTime(), number: useFormatNumber() };
  const entries = [
    ...lifecycle(shift, formatters),
    ...shift.validation_timeline.flatMap((decision) => [
      decisionEntry(decision, formatters),
      ...replyEntries(decision, formatters),
    ]),
  ];
  return (
    <Section title={t("shift.page.history")}>
      <div aria-live="polite">
        <Timeline label={t("shift.page.history")} entries={entries} />
      </div>
    </Section>
  );
}
