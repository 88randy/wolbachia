import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { NotFoundState } from "../../states/NotFoundState";
import { useInventoryContext } from "../use-inventory-context";
import { isDiscrepancyDenied } from "../transfers/discrepancy-query";
import { supplyDiscrepancyOptions } from "./supply-discrepancy-query";
import { SupplyDiscrepancyDetail } from "./SupplyDiscrepancyDetail";

/** W14 renders the retained real supply discrepancy; closed records remain readable. */
export function SupplyDiscrepancyRecord({ code }: { code: string }) {
  const { t } = useTranslation();
  const query = useQuery(supplyDiscrepancyOptions(useInventoryContext(), code));
  if (isDiscrepancyDenied(query.error)) return <NotFoundState />;
  if (query.isPending || query.isPlaceholderData) return <CardSkeleton />;
  if (query.isError)
    return (
      <ErrorState
        message={t("discrepancies.page.readError")}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  if (!query.data || query.data.code !== code) return <NotFoundState />;
  return <SupplyDiscrepancyDetail record={query.data} />;
}
