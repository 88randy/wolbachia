import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useLanguage } from "../i18n/use-language";
import { useCan } from "../session/use-can";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Section } from "../components/kit/Section";
import { changeReasonKey } from "./motorcycle-change-reason";
import type { ShiftDetail } from "./shift-validation";

const HEAD = "font-mono text-xs font-semibold tracking-wide text-ink-2 uppercase";
const NUMBER = "text-right font-mono tabular-nums";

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
    <TableRow>
      <TableCell className="font-mono">{use.sequence}</TableCell>
      <TableCell>
        <MotorcycleCell code={use.motorcycle_code} />
      </TableCell>
      <TableCell>
        <time dateTime={use.started_at_device}>{format(use.started_at_device)}</time>
      </TableCell>
      <TableCell>
        <EndCell at={use.ended_at_device} />
      </TableCell>
      <TableCell className={NUMBER}>
        {km(use.start_km)} → {km(use.end_km)}
      </TableCell>
      <TableCell className={NUMBER}>{km(driven)}</TableCell>
      <TableCell>
        {use.reason_code ? t(changeReasonKey(use.reason_code)) : t("shift.uses.firstSegment")}
      </TableCell>
      <TableCell>
        <IncidentLinks codes={use.incident_codes} />
      </TableCell>
    </TableRow>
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
    <Table aria-label={t("shift.uses.caption")}>
      <TableHeader className="bg-surface-muted">
        <TableRow>
          {HEADERS.map((key) => (
            <TableHead key={key} scope="col" className={HEAD}>
              {t(key)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {uses.map((use) => (
          <UseRow key={use.id} use={use} />
        ))}
      </TableBody>
    </Table>
  );
}

/** Every motorcycle the courier used in the shift, in order, with the incident of a breakdown. */
export function ShiftMotorcycleUses({ uses }: { uses: ShiftDetail["motorcycle_uses"] }) {
  const { t } = useTranslation();
  if (uses.length === 0) return null;
  return (
    <Section title={t("shift.uses.title")} inset="flush">
      <UsesTable uses={uses} />
    </Section>
  );
}
