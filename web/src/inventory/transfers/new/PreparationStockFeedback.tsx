import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../ui/ErrorState";
import { InlineNotice } from "../../../ui/InlineNotice";
import { Skeleton } from "../../../ui/Skeleton";
import type { NewTransfer } from "./use-new-transfer";
export function PreparationStockFeedback({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const { query } = form.stock;
  if (query.isPending) return <Skeleton />;
  if (query.isError)
    return (
      <ErrorState
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  return query.data.count === 0 ? <InlineNotice>{t("transfers.new.noStock")}</InlineNotice> : null;
}
