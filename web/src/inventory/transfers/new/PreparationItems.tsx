import { useTranslation } from "react-i18next";
import { FormSection } from "../../../components/kit/FormSection";
import type { NewTransfer } from "./use-new-transfer";
import { PreparationLine } from "./PreparationLine";
import { PreparationScan } from "./PreparationScan";
import { PreparationStockFeedback } from "./PreparationStockFeedback";
import { PreparationStockPager } from "./PreparationStockPager";

/** Scan bar first, then what has been added (rows with a choice only; the starter row is empty). */
export function PreparationItems({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const { originId, destinationId, lines } = form.draft;
  const listed = lines.filter((line) => form.choices.has(line.choiceId));
  return (
    <FormSection title={t("transfers.new.section.items")} description={t("transfers.new.advisory")}>
      {originId && destinationId ? (
        <div className="flex flex-col gap-4">
          <PreparationScan key={`${originId}:${destinationId}`} form={form} />
          <PreparationStockFeedback form={form} />
          <PreparationStockPager form={form} />
          {listed.length === 0 ? (
            <p className="m-0 text-label text-ink-2">{t("transfers.new.scanEmpty")}</p>
          ) : (
            <ul
              aria-label={t("transfers.new.section.items")}
              className="m-0 flex list-none flex-col gap-3 p-0"
            >
              {listed.map((line) => (
                <PreparationLine key={line.key} form={form} line={line} />
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="m-0 text-label text-ink-2">{t("transfers.new.pickRouteFirst")}</p>
      )}
    </FormSection>
  );
}
