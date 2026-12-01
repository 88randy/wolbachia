import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { Button } from "../../ui/Button";
import { manifestLineLabel } from "./transfer-identities";

export function TransferScanChoice(props: {
  match: Schemas["TransferCodeMatch"];
  isBlocked: boolean;
  onChoose: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={props.isBlocked}
      onClick={() => {
        props.onChoose(props.match.line_id);
      }}
    >
      {manifestLineLabel(props.match, t)}
    </Button>
  );
}
