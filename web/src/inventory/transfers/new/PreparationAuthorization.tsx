import { CardSkeleton } from "../../../ui/CardSkeleton";
import { ErrorState } from "../../../ui/ErrorState";
import type { NewTransfer } from "./use-new-transfer";
/** Restoring an uncertain command waits for fresh complete-vector action authority. */
export function PreparationAuthorization({ form }: { form: NewTransfer }) {
  return form.stock.query.isError ? (
    <ErrorState
      onRetry={() => {
        void form.stock.query.refetch();
      }}
    />
  ) : (
    <CardSkeleton />
  );
}
