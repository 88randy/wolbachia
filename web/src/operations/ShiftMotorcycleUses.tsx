import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useLanguage } from "../i18n/use-language";
import { useCan } from "../session/use-can";
import { Card } from "../ui/Card";
import { ScrollRegion } from "../ui/ScrollRegion";
import { changeReasonKey } from "./motorcycle-change-reason";
import type { ShiftDetail } from "./shift-validation";
import styles from "./shifts.module.css";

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

function UseRow({ use }: { use: Use }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const km = useKm();
  const driven = use.end_km === null ? null : use.end_km - use.start_km;
  return (
    <tr>
      <th scope="row">{use.sequence}</th>
      <td>
        <MotorcycleCell code={use.motorcycle_code} />
      </td>
      <td>
        <time dateTime={use.started_at_device}>{format(use.started_at_device)}</time>
      </td>
      <td>
        <EndCell at={use.ended_at_device} />
      </td>
      <td className={styles.number}>
        {km(use.start_km)} → {km(use.end_km)}
      </td>
      <td className={styles.number}>{km(driven)}</td>
      <td>
        {use.reason_code ? t(changeReasonKey(use.reason_code)) : t("shift.uses.firstSegment")}
      </td>
      <td>
        <IncidentLinks codes={use.incident_codes} />
      </td>
    </tr>
  );
}

const HEADERS = [
  "shift.uses.segment",
  "shift.uses.motorcycle",
  "shift.uses.from",
  "shift.uses.to",
  "shift.uses.km",
  "shift.uses.driven",
  "shift.uses.reason",
  "shift.uses.incident",
] as const;

function UsesTable({ uses }: { uses: readonly Use[] }) {
  const { t } = useTranslation();
  return (
    <table className={styles.uses}>
      <caption className="sr-only">{t("shift.uses.caption")}</caption>
      <thead>
        <tr>
          {HEADERS.map((key) => (
            <th key={key} scope="col">
              {t(key)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {uses.map((use) => (
          <UseRow key={use.id} use={use} />
        ))}
      </tbody>
    </table>
  );
}

/** Every motorcycle the courier used in the shift, in order, with the incident of a breakdown. */
export function ShiftMotorcycleUses({ uses }: { uses: ShiftDetail["motorcycle_uses"] }) {
  const { t } = useTranslation();
  if (uses.length === 0) return null;
  return (
    <Card title={t("shift.uses.title")}>
      <ScrollRegion label={t("shift.uses.title")}>
        <UsesTable uses={uses} />
      </ScrollRegion>
    </Card>
  );
}
