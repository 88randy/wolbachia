import { useTranslation } from "react-i18next";
import { Button } from "../../../ui/Button";
import { choiceKey } from "./transfer-draft";
import { PreparationScanChoiceButton } from "./PreparationScanChoiceButton";
import type { Ambiguity, TransferScan } from "./use-transfer-scan";

export function PreparationScanChoiceGroup(props: { item: Ambiguity; scan: TransferScan }) {
  const { t } = useTranslation();
  const { item, scan } = props;
  const dismiss = () => {
    scan.dismiss(item.code);
  };
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-2 text-label font-semibold text-ink">
        {t("transfers.new.scanChoose", { code: item.code })}
      </legend>
      <div className="flex flex-wrap gap-2">
        {item.choices.map((choice) => (
          <PreparationScanChoiceButton
            key={choiceKey(choice)}
            choice={choice}
            code={item.code}
            onChoose={scan.choose}
          />
        ))}
        <Button type="button" variant="ghost" onClick={dismiss}>
          {t("common.actions.cancel")}
        </Button>
      </div>
    </fieldset>
  );
}
