import { useTranslation } from "react-i18next";
import { Button } from "../../../ui/Button";
import { preparationLabel } from "./preparation-label";
import type { StockChoice } from "./transfer-draft";

export function PreparationScanChoiceButton(props: {
  choice: StockChoice;
  code: string;
  onChoose: (code: string, choice: StockChoice) => void;
}) {
  const { t } = useTranslation();
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={() => {
        props.onChoose(props.code, props.choice);
      }}
    >
      {preparationLabel(props.choice, t)}
    </Button>
  );
}
