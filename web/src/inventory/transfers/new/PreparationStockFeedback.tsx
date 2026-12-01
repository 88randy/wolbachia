import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../ui/ErrorState";
import { InlineNotice } from "../../../ui/InlineNotice";
import { Skeleton } from "../../../ui/Skeleton";
import type { NewTransfer } from "./use-new-transfer";
export function PreparationStockFeedback({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const { query, filter } = form.stock;
  if (query.isPending) return <Skeleton />;
  if (query.isError)
    return (
      <ErrorState
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  if (query.data.count !== 0) return null;
  return (
    <InlineNotice>
      {filter.search
        ? t("transfers.new.noStockResults", { search: filter.search })
        : t("transfers.new.noStock")}
    </InlineNotice>
  );
}
