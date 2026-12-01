import { useTranslation } from "react-i18next";
import { Button } from "../../../ui/Button";
import type { NewTransfer } from "./use-new-transfer";
import { PreparationLine } from "./PreparationLine";
import { PreparationStockFeedback } from "./PreparationStockFeedback";
import { PreparationStockPager } from "./PreparationStockPager";
export function PreparationStockEditor({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  return (
    <>
      <PreparationStockFeedback form={form} />
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {form.draft.lines.map((line, index) => (
          <PreparationLine key={line.key} form={form} line={line} index={index} />
        ))}
      </ul>
      <PreparationStockPager form={form} />
      <Button variant="secondary" disabled={form.isBusy || form.isFrozen} onClick={form.addLine}>
        {t("inventory.lineItems.add")}
      </Button>
    </>
  );
}
