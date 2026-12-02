import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { Timeline } from "../components/kit/Timeline";
import type { TimelineEntry } from "../components/kit/Timeline";
import { useFormatDateTime } from "../format/use-format-date-time";
import { ShiftDecisionMetadata } from "./ShiftDecisionMetadata";
import type { ShiftDetail } from "./shift-validation";

type Format = ReturnType<typeof useFormatDateTime>;
type Translate = (key: MessageKey) => string;

function lifecycle(shift: ShiftDetail, t: Translate, format: Format): TimelineEntry[] {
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

function decisions(shift: ShiftDetail, t: Translate, format: Format): TimelineEntry[] {
  return shift.validation_timeline.map((decision) => ({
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
  }));
}

/** Opening, closing and every validation decision of the shift on one rail, oldest first. */
export function ShiftTimeline({ shift }: { shift: ShiftDetail }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const entries = [...lifecycle(shift, t, format), ...decisions(shift, t, format)];
  return (
    <Section title={t("shift.page.history")}>
      <div aria-live="polite">
        <Timeline label={t("shift.page.history")} entries={entries} />
      </div>
    </Section>
  );
}
