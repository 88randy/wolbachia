import { unitLabel } from "../../unit-label";
import { useTranslation } from "react-i18next";
import { TextField } from "../../../forms/TextField";
import { useLanguage } from "../../../i18n/use-language";
import { formatInventoryQuantity } from "../../format-inventory-quantity";
import type { NewTransfer } from "./use-new-transfer";
import type { DraftLine } from "./transfer-draft";
import { PreparationSafety } from "./PreparationSafety";
interface QuantityProps {
  form: NewTransfer;
  line: DraftLine;
  index: number;
}
function useQuantityField({ form, line, index }: QuantityProps) {
  const { t } = useTranslation();
  return {
    id: `transfer-line-${String(index)}-quantity`,
    name: "quantity",
    inputMode: "decimal" as const,
    label: t("inventory.lineItems.quantityOf", { number: index + 1 }),
    value: line.quantity,
    disabled: !form.choices.has(line.choiceId) || form.isBusy || form.isFrozen,
    onChange: (event: import("react").ChangeEvent<HTMLInputElement>) => {
      form.setLine(line.key, { quantity: event.target.value });
    },
  };
}
export function PreparationQuantity(props: QuantityProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { form, line } = props;
  const field = useQuantityField(props);
  const selected = form.choices.get(line.choiceId);
  const available = selected
    ? `${formatInventoryQuantity(selected.available, language)} ${unitLabel(t, selected.unit)}`
    : "—";
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="m-0 text-sm text-ink-2">
        {t("inventory.lineItems.available")}: {available}
      </p>
      <TextField {...field} />
      <PreparationSafety choice={selected} />
    </div>
  );
}
