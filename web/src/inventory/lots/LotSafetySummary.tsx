import { StatusBadge } from "@/components/kit/StatusBadge";
import { Link, useSearch } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { formatCalendarDate } from "../../format/format-date";
import { useLanguage } from "../../i18n/use-language";
import { fieldKeys, blockerKeys } from "../inventory-fields";
import { lotProtocolOf } from "../inventory-protocol";
import { ProtocolFacts } from "../ProtocolFacts";
import { useInventoryContext } from "../use-inventory-context";
import { conditionReturnSearch } from "../conditions/condition-return-search";

type Lot = Schemas["Lot"];

/** What still blocks dispatch: missing fields and blockers, or "none". */
function Requirements({ lot }: { lot: Lot }) {
  const { t } = useTranslation();
  const items = [
    ...lot.missing_fields.map((field) => t(fieldKeys[field] ?? "inventory.state.required")),
    ...lot.blocked_by.map((blocker) =>
      t(blockerKeys[blocker.reason] ?? "inventory.blocker.unknown"),
    ),
  ];
  return (
    <div role="status" className="flex flex-col gap-1 text-label">
      <p className="m-0 font-medium text-ink">{t("inventory.state.dispatch")}</p>
      {items.length === 0 ? (
        <p className="m-0 text-ink-2">{t("inventory.state.noBlockers")}</p>
      ) : (
        <ul className="m-0 list-disc pl-5 text-ink-2">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function useExpiry(lot: Lot) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const { language } = useLanguage();
  if (lot.expiry_date) return formatCalendarDate(lot.expiry_date, language);
  return lot.expiry ? format(lot.expiry) : t("inventory.state.unconfigured");
}

function ConditionsLink({ lot }: { lot: Lot }) {
  const { t } = useTranslation();
  const { readContext } = useInventoryContext();
  const search = conditionReturnSearch(readContext, useSearch({ strict: false }));
  return (
    <Link
      to="/inventory/lots/$code/conditions"
      params={{ code: lot.code }}
      search={search}
      className="text-label font-medium text-action-strong"
    >
      {t("conditions.page.title")}
    </Link>
  );
}

/** The lot's rail: safety state, expiry, protocol and what blocks dispatch (W10 read mode). */
export function LotSafetySummary({ lot }: { lot: Lot }) {
  const { t } = useTranslation();
  const protocol = lotProtocolOf(lot);
  const facts = [
    {
      id: "status",
      label: t("inventory.field.status"),
      value: <StatusBadge domain="lot" state={lot.status} />,
    },
    { id: "expiry", label: t("inventory.field.expiry"), value: useExpiry(lot) },
    {
      id: "protocol",
      label: t("inventory.section.protocol"),
      value: protocol?.name || t("inventory.state.unconfigured"),
    },
  ];
  return (
    <Section title={t("inventory.section.safety")} actions={<ConditionsLink lot={lot} />}>
      <div className="flex flex-col gap-4">
        <FactList facts={facts} />
        {protocol && <ProtocolFacts protocol={protocol} />}
        <Requirements lot={lot} />
        {lot.admission_id && (
          <p className="m-0 text-caption text-ink-2">{t("inventory.state.immutable")}</p>
        )}
      </div>
    </Section>
  );
}
