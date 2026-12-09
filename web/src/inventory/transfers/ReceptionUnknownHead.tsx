import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { StatusPill } from "../../ui/StatusPill";
import { useLanguage } from "../../i18n/use-language";
import { formatInventoryQuantity } from "../format-inventory-quantity";
import { manifestLineLabel } from "./transfer-identities";

/** The unknown code and amount, and the line that replaced it once the right label was scanned. */
export function ReceptionUnknownHead(props: {
  scan: Schemas["UnidentifiedExtraRequest"];
  replacedBy: Schemas["TransferLine"] | undefined;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { scan, replacedBy } = props;
  const quantity = formatInventoryQuantity(scan.quantity, language);
  return (
    <>
      <p className="m-0 text-sm font-semibold text-ink">
        {t("transfers.unknown.item", { code: scan.unidentified_code, quantity })}
      </p>
      {replacedBy && (
        <StatusPill tone="success">
          {t("transfers.unknown.corrected", { line: manifestLineLabel(replacedBy, t) })}
        </StatusPill>
      )}
    </>
  );
}
