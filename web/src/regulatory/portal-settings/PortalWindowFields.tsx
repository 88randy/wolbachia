import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { DateField } from "../../ui/DateField";
import type { PeriodDraft } from "./portal-config";

interface PortalWindowFieldsProps {
  id: string;
  period: PeriodDraft;
  onChange: (change: Partial<PeriodDraft>) => void;
  /** Already translated problem of the number of weeks. */
  weeksError: string | undefined;
}

function WeeksField({ id, period, onChange, weeksError }: PortalWindowFieldsProps) {
  const { t } = useTranslation();
  return (
    <TextField
      id={`${id}-weeks`}
      label={t("regulatory.portal.weeks")}
      error={weeksError}
      type="number"
      inputMode="numeric"
      min={1}
      value={period.weeks}
      onChange={(event) => {
        onChange({ weeks: event.target.value });
      }}
    />
  );
}

function RangeFields({ id, period, onChange }: Omit<PortalWindowFieldsProps, "weeksError">) {
  const { t } = useTranslation();
  return (
    <>
      <DateField
        id={`${id}-from`}
        label={t("regulatory.portal.from")}
        value={period.from}
        onChange={(from) => {
          onChange({ from });
        }}
      />
      <DateField
        id={`${id}-to`}
        label={t("regulatory.portal.to")}
        value={period.to}
        onChange={(to) => {
          onChange({ to });
        }}
      />
    </>
  );
}

/** The extra fields of a period kind: the number of weeks, or the two dates of a range. */
export function PortalWindowFields(props: PortalWindowFieldsProps) {
  if (props.period.kind === "last_weeks") return <WeeksField {...props} />;
  if (props.period.kind === "all_time") return null;
  return <RangeFields id={props.id} period={props.period} onChange={props.onChange} />;
}
