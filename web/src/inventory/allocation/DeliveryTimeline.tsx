import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { statusOf } from "./use-assignment-panel";

function Entry(props: { title: string; detail?: string | undefined; tone?: "warning" }) {
  return (
    <li className="flex min-w-0 flex-col gap-0.5 border-l-2 border-line pl-4">
      <span
        className={`text-sm font-semibold ${props.tone === "warning" ? "text-warning-fg" : "text-ink"}`}
      >
        {props.title}
      </span>
      {props.detail && <span className="text-label text-ink-2">{props.detail}</span>}
    </li>
  );
}

type Life = NonNullable<Schemas["SupplyAssignmentRead"]["lifecycle"]>;

function ReleasedEntry({ life }: { life: Life }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <Entry
      title={t("allocation.delivery.timeline.released")}
      detail={t("allocation.delivery.timeline.by", {
        name: life.released_by_name ?? "—",
        when: life.released_at ? format(life.released_at) : "—",
      })}
    />
  );
}

function SignatureEntry({ signature }: { signature: NonNullable<Life["signature"]> }) {
  const { t } = useTranslation();
  const detail = signature.channel
    ? t(`allocation.delivery.channel.${signature.channel}`, { name: signature.captured_by ?? "—" })
    : t("allocation.delivery.channel.waiting");
  return <Entry title={t(`allocation.delivery.signature.${signature.state}`)} detail={detail} />;
}

function CancelledEntry({ life, cancelledAt }: { life: Life; cancelledAt: string }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <Entry
      tone="warning"
      title={t("allocation.delivery.timeline.cancelled")}
      detail={t("allocation.delivery.timeline.cancelDetail", {
        name: life.cancelled_by_name ?? "—",
        when: format(cancelledAt),
        reason: life.cancel_reason ?? "—",
      })}
    />
  );
}

/** What happened, in order: planned, handed out (with signature), received, or voided with reason. */
export function DeliveryTimeline({ assignment }: { assignment: Schemas["SupplyAssignmentRead"] }) {
  const { t } = useTranslation();
  const life = assignment.lifecycle;
  return (
    <ol className="m-0 flex list-none flex-col gap-4 p-0">
      <Entry
        title={t("allocation.delivery.timeline.planned")}
        detail={t("allocation.delivery.timeline.revision", { number: assignment.revision })}
      />
      {life?.release_id && <ReleasedEntry life={life} />}
      {life?.signature && <SignatureEntry signature={life.signature} />}
      {statusOf(assignment) === "received" && (
        <Entry title={t("allocation.delivery.timeline.received")} />
      )}
      {life?.cancelled_at && <CancelledEntry life={life} cancelledAt={life.cancelled_at} />}
    </ol>
  );
}
