import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import type { InventoryFieldsProps } from "../inventory-form-types";
import { LotBiologicalFields } from "./LotBiologicalFields";
import { LotIdentityFields } from "./LotIdentityFields";
import { LotPlacementFields } from "./LotPlacementFields";
import { LotProtocolSummary } from "./LotProtocolSummary";
import { LotScanFill } from "./LotScanFill";

/** The sections of the lot form, in reading order. */
export function LotFields(fields: InventoryFieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      {!fields.previous && <LotScanFill {...fields} />}
      <FormSection title={t("inventory.section.lotWhat")}>
        <LotIdentityFields {...fields} />
      </FormSection>
      <FormSection title={t("inventory.section.lotWhere")}>
        <LotPlacementFields {...fields} />
      </FormSection>
      <FormSection
        title={t("inventory.section.lotBiological")}
        description={t("inventory.section.lotBiologicalHint")}
      >
        <LotBiologicalFields {...fields} />
      </FormSection>
      <LotProtocolSummary {...fields} />
    </>
  );
}
