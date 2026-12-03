import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { Disclosure } from "../../ui/Disclosure";
import { timeZoneLongName } from "../../format/time-zone";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { useLanguage } from "../../i18n/use-language";
import { Section } from "../../components/kit/Section";
import { InlineNotice } from "../../ui/InlineNotice";
import { ProtocolFacts } from "../ProtocolFacts";
import { ConditionSlots } from "./ConditionSlots";
import { ConditionBlockers } from "./ConditionBlockers";
import styles from "../inventory.module.css";
import conditionStyles from "./conditions.module.css";

export function ConditionSummary({ status }: { status: Schemas["ConditionStatus"] }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const formatDay = useFormatCalendarDate();
  return (
    <Section title={t("conditions.section.today")}>
      <div className={[styles.notes, conditionStyles.summary].join(" ")}>
        <p>
          {formatDay(status.local_date)} · {timeZoneLongName(status.timezone, language)}
        </p>
        <StatusBadge domain="lot" state={status.status} />
        {!status.is_protocol_configured && (
          <InlineNotice tone="warning">{t("conditions.state.unconfigured")}</InlineNotice>
        )}
        <ConditionSlots slots={status.slots} />
        <ConditionBlockers status={status} />
        <Disclosure title={t("conditions.section.protocol")}>
          <ProtocolFacts protocol={status.protocol} />
        </Disclosure>
      </div>
    </Section>
  );
}
