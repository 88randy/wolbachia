import { Link } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useLanguage } from "../i18n/use-language";
import { useCan } from "../session/use-can";
import { CardTable } from "../components/kit/CardTable";
import type { CardTableColumn } from "../components/kit/CardTable";
import { Section } from "../components/kit/Section";
import { changeReasonKey } from "./motorcycle-change-reason";
import type { ShiftDetail } from "./shift-validation";

type Use = ShiftDetail["motorcycle_uses"][number];

function IncidentLinks({ codes }: { codes: readonly string[] }) {
  const { t } = useTranslation();
  if (codes.length === 0) return <>{t("shift.uses.none")}</>;
  return (
    <>
      {codes.map((code) => (
        <Link
          key={code}
          to="/incidents/$code"
          params={{ code }}
          aria-label={t("shift.uses.openIncident", { code })}
        >
          {code}
        </Link>
      ))}
    </>
  );
}

function MotorcycleCell({ code }: { code: string }) {
  const { t } = useTranslation();
  const canOpenFleet = useCan()("motorcycle.read");
  if (!canOpenFleet) return <>{code}</>;
  return (
    <Link
      to="/fleet/motorcycles/$code"
      params={{ code }}
      aria-label={t("shift.uses.openMotorcycle", { code })}
    >
      {code}
    </Link>
  );
}

function EndCell({ at }: { at: string | null }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  if (at === null) return <>{t("shift.uses.inProgress")}</>;
  return <time dateTime={at}>{format(at)}</time>;
}

function useKm() {
  const { language } = useLanguage();
  return (value: number | null) => (value === null ? "…" : value.toLocaleString(language));
}

type Translate = (key: MessageKey) => string;

/** Which motorcycle, and when: the segment number gives way first on a narrow card. */
function segmentColumns(t: Translate, format: (at: string) => string): CardTableColumn<Use>[] {
  return [
    {
      id: "segment",
      header: t("shift.uses.segment"),
      cell: (use) => use.sequence,
      align: "end",
      priority: "low",
    },
    {
      id: "motorcycle",
      header: t("shift.uses.motorcycle"),
      cell: (use) => <MotorcycleCell code={use.motorcycle_code} />,
      fit: "nowrap",
    },
    {
      id: "from",
      header: t("shift.uses.from"),
      cell: (use) => <time dateTime={use.started_at_device}>{format(use.started_at_device)}</time>,
      fit: "nowrap",
    },
    {
      id: "to",
      header: t("shift.uses.to"),
      cell: (use) => <EndCell at={use.ended_at_device} />,
      fit: "nowrap",
    },
  ];
}

/** Distance: the odometer range gives way on a narrow card (the driven km stays). */
function distanceColumns(
  t: Translate,
  km: (value: number | null) => string,
): CardTableColumn<Use>[] {
  return [
    {
      id: "km",
      header: t("shift.uses.km"),
      cell: (use) => `${km(use.start_km)} → ${km(use.end_km)}`,
      align: "end",
      priority: "low",
    },
    {
      id: "driven",
      header: t("shift.uses.driven"),
      cell: (use) => km(use.end_km === null ? null : use.end_km - use.start_km),
      align: "end",
    },
  ];
}

/** Why the motorcycle changed, and the incident of a breakdown. */
function changeColumns(t: Translate): CardTableColumn<Use>[] {
  return [
    {
      id: "reason",
      header: t("shift.uses.reason"),
      cell: (use) =>
        use.reason_code ? t(changeReasonKey(use.reason_code)) : t("shift.uses.firstSegment"),
    },
    {
      id: "incident",
      header: t("shift.uses.incident"),
      cell: (use) => <IncidentLinks codes={use.incident_codes} />,
    },
  ];
}

/** Every motorcycle the courier used in the shift, in order, with the incident of a breakdown. */
export function ShiftMotorcycleUses({ uses }: { uses: ShiftDetail["motorcycle_uses"] }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const km = useKm();
  if (uses.length === 0) return null;
  return (
    <Section title={t("shift.uses.title")} inset="flush">
      <CardTable
        label={t("shift.uses.caption")}
        columns={[...segmentColumns(t, format), ...distanceColumns(t, km), ...changeColumns(t)]}
        rows={uses}
        rowKey={(use) => use.id}
      />
    </Section>
  );
}
