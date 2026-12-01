import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Combobox } from "../../../ui/Combobox";
import { Button } from "../../../ui/Button";
import { PreparationQuantity } from "./PreparationQuantity";

import type { NewTransfer } from "./use-new-transfer";
import type { DraftLine } from "./transfer-draft";
import { choiceKey } from "./transfer-draft";
import { preparationLabel } from "./preparation-label";

function useLineField(props: { form: NewTransfer; line: DraftLine; index: number }) {
  const { t } = useTranslation();
  const { form, line, index } = props;
  const selected = form.choices.get(line.choiceId);
  return {
    id: `transfer-line-${String(index)}-lot`,
    value: line.choiceId,
    selectedLabel: selected ? preparationLabel(selected, t) : undefined,
    options: (form.stock.query.data?.results ?? []).map((choice) => ({
      value: choiceKey(choice),
      label: preparationLabel(choice, t),
    })),
    ariaLabel: t("inventory.lineItems.lotOf", { number: index + 1 }),
    disabled: form.isBusy || form.isFrozen,
    isLoading: form.stock.query.isPending,
    emptyMessage: form.stock.filter.search
      ? t("transfers.new.noStockResults", { search: form.stock.filter.search })
      : t("transfers.new.noStock"),
    onSearch: form.stock.setSearch,
    onValueChange: (value: string) => {
      const choice = form.choices.get(value);
      if (choice) form.select(line.key, choice);
    },
  };
}
export function PreparationLine(props: { form: NewTransfer; line: DraftLine; index: number }) {
  const { t } = useTranslation();
  const field = useLineField(props);
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-xl border border-line p-4">
      <label htmlFor={field.id}>
        {t("inventory.lineItems.lotOf", { number: props.index + 1 })}
      </label>
      <Combobox {...field} />
      <PreparationQuantity {...props} />
      <Button
        variant="ghost"
        leadingIcon={<X aria-hidden="true" />}
        disabled={props.form.isBusy || props.form.isFrozen}
        aria-label={t("inventory.lineItems.remove", { number: props.index + 1 })}
        onClick={() => {
          props.form.removeLine(props.line.key);
        }}
      />
    </li>
  );
}
