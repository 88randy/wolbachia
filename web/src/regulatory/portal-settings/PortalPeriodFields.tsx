import { useTranslation } from "react-i18next";
import { Select } from "../../forms/Select";
import { PortalWindowFields } from "./PortalWindowFields";
import { PERIOD_CHOICE_LABEL, PERIOD_KINDS } from "./portal-config";
import type { PeriodDraft } from "./portal-config";

interface PortalPeriodFieldsProps {
  id: string;
  label: string;
  period: PeriodDraft;
  onChange: (change: Partial<PeriodDraft>) => void;
  /** Already translated problems of the kind (dates) and of the number of weeks. */
  periodError: string | undefined;
  weeksError: string | undefined;
}

function PeriodKindSelect({ id, label, period, onChange }: PortalPeriodFieldsProps) {
  const { t } = useTranslation();
  return (
    <Select
      id={`${id}-kind`}
      label={label}
      value={period.kind}
      options={PERIOD_KINDS.map((kind) => ({
        value: kind,
        label: t(PERIOD_CHOICE_LABEL[kind]),
      }))}
      onChange={(event) => {
        const kind = PERIOD_KINDS.find((item) => item === event.target.value);
        if (kind !== undefined) onChange({ kind });
      }}
    />
  );
}

/** One period: all history, the last N weeks, or a date range. */
export function PortalPeriodFields(props: PortalPeriodFieldsProps) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <PeriodKindSelect {...props} />
      <PortalWindowFields
        id={props.id}
        period={props.period}
        onChange={props.onChange}
        weeksError={props.weeksError}
      />
      {props.periodError !== undefined && (
        <p role="alert" className="m-0 w-full text-xs font-semibold text-critical-fg">
          {props.periodError}
        </p>
      )}
    </div>
  );
}
