import { useTranslation } from "react-i18next";
import { Combobox } from "../../../ui/Combobox";
import type { NewTransfer } from "./use-new-transfer";
import type { StockChoice } from "./transfer-draft";
import { choiceKey } from "./transfer-draft";
import { preparationLabel } from "./preparation-label";

function usePickerOptions(form: NewTransfer) {
  const { t } = useTranslation();
  const { query, filter } = form.stock;
  return {
    options: (query.data?.results ?? []).map((choice) => ({
      value: choiceKey(choice),
      label: preparationLabel(choice, t),
    })),
    isLoading: query.isPending,
    emptyMessage: filter.search
      ? t("transfers.new.noStockResults", { search: filter.search })
      : t("transfers.new.noStock"),
  };
}

/** The list fallback of the scan bar: same server-searched, paged choices as before. */
export function PreparationPicker(props: {
  form: NewTransfer;
  onPick: (choice: StockChoice) => void;
}) {
  const { t } = useTranslation();
  const { form, onPick } = props;
  return (
    <div className="flex w-64 max-w-full flex-col gap-2 @xl:mt-6">
      <Combobox
        id="transfer-pick"
        value=""
        placeholder={t("transfers.new.pickLabel")}
        ariaLabel={t("transfers.new.pickLabel")}
        disabled={form.isBusy || form.isFrozen}
        onSearch={form.stock.setSearch}
        {...usePickerOptions(form)}
        onValueChange={(value) => {
          const choice = form.choices.get(value);
          if (choice) onPick(choice);
        }}
      />
    </div>
  );
}
