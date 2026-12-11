import { useT } from "../../i18n/I18nProvider.tsx";
import { Counter } from "../../ui/Counter.tsx";
import { ShiftField } from "../shift-open/ShiftField.tsx";

/** Whole numbers use plus and minus; a fractional quantity falls back to a decimal field. */
export function ReturnedField({
  returned,
  onChange,
}: {
  readonly returned: string;
  readonly onChange: (value: string) => void;
}) {
  const t = useT();
  if (!Number.isInteger(Number(returned || "0")))
    return (
      <ShiftField label={t("field.close.returned")} value={returned} decimal onChange={onChange} />
    );
  return (
    <Counter
      label={t("field.close.returned")}
      value={Number(returned || "0")}
      onChange={(value) => {
        onChange(String(value));
      }}
    />
  );
}
