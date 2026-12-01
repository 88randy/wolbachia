import { TransferScanChoice } from "./TransferScanChoice";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import type { TransferScannerProps } from "./TransferScanner";

/** Ambiguity stays explicit; the operator selects a retained human identity, never a UUID. */
export function TransferScanChoices({ model, isBlocked }: TransferScannerProps) {
  const { t } = useTranslation();
  if (model.matches.length === 0) return null;
  return (
    <fieldset>
      <legend>{t("transfers.scan.ambiguous")}</legend>
      <div className="flex flex-wrap gap-2">
        {model.matches.map((match) => (
          <TransferScanChoice
            key={match.line_id}
            match={match}
            isBlocked={isBlocked}
            onChoose={model.choose}
          />
        ))}
        <Button type="button" variant="secondary" onClick={model.cancelChoice}>
          {t("common.actions.cancel")}
        </Button>
      </div>
    </fieldset>
  );
}
