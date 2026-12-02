import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { Timeline } from "../../components/kit/Timeline";
import type { TimelineEntry } from "../../components/kit/Timeline";
import { useFormatDateTime } from "../../format/use-format-date-time";
import type { PcrDetail } from "./pcr-api";
import { usePcrDownload } from "./use-pcr-command";

type PcrEvent = Schemas["PcrEvent"];
type Translate = (key: MessageKey, params?: Record<string, unknown>) => string;

const EVIDENCE_EXTENSION: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
};

function EvidenceLink({ batch, event }: { batch: PcrDetail; event: PcrEvent }) {
  const { t } = useTranslation();
  const download = usePcrDownload();
  const extension = EVIDENCE_EXTENSION[event.evidence_type ?? ""] ?? "jpg";
  return (
    <button
      type="button"
      className="w-fit cursor-pointer border-0 bg-transparent p-0 text-label font-semibold text-action hover:underline"
      onClick={() => {
        void download(
          { kind: "evidence", id: batch.id, event_id: event.id },
          `${batch.code}-envio.${extension}`,
        );
      }}
    >
      {t("pcr.detail.downloadEvidence")}
    </button>
  );
}

function eventLines(event: PcrEvent, t: Translate): string[] {
  return [
    event.author_name ?? "",
    event.tracking_number && t("pcr.detail.tracking", { number: event.tracking_number }),
    event.carrier && t("pcr.detail.carrier", { name: event.carrier }),
    event.reason && t("pcr.detail.reasonLabel", { reason: event.reason }),
  ].filter((line) => line !== "");
}

function EventDetail({ batch, event }: { batch: PcrDetail; event: PcrEvent }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-col gap-0.5">
      {event.undone && <strong className="text-warning-fg">{t("pcr.detail.undone")}</strong>}
      {eventLines(event, t).map((line) => (
        <span key={line}>{line}</span>
      ))}
      {event.has_evidence && <EvidenceLink batch={batch} event={event} />}
    </span>
  );
}

/** What happened to a PCR test, oldest first: created, then every step (undone ones struck). */
export function PcrTimeline({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const created: TimelineEntry = {
    id: "created",
    title: t("pcr.status.preparing"),
    dateTime: batch.created_at,
    when: format(batch.created_at),
    detail: batch.author_name,
    tone: "info",
  };
  const steps = batch.events.map((event) => ({
    id: event.id,
    title: (
      <span className={event.undone ? "line-through" : undefined}>
        {t(`pcr.event.${event.kind}`)}
      </span>
    ),
    dateTime: event.occurred_at,
    when: format(event.occurred_at),
    detail: <EventDetail batch={batch} event={event} />,
    tone: event.undone ? ("neutral" as const) : ("success" as const),
  }));
  return (
    <Section title={t("pcr.detail.history")}>
      <Timeline label={t("pcr.detail.history")} entries={[created, ...steps]} />
    </Section>
  );
}
