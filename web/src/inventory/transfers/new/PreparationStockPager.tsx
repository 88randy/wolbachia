import type { NewTransfer } from "./use-new-transfer";
import { PreparationPager } from "./PreparationPager";
export function PreparationStockPager({ form }: { form: NewTransfer }) {
  const { query, filter, setFilter } = form.stock;
  return (
    <PreparationPager
      page={filter.page}
      hasNext={Boolean(query.data?.next)}
      isBusy={query.isFetching}
      onPage={(page) => {
        setFilter({ ...filter, page });
      }}
    />
  );
}
