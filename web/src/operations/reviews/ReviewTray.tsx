import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePeek } from "../../components/kit/use-peek";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { REVIEW_TABLE, reviewTableQuery } from "./review-table";
import { reviewListOptions, REVIEW_PAGE_SIZE } from "./review-query";
import type { ReviewScope } from "./review-query";
import { useReviewColumns } from "./use-review-columns";
import { operationTableData } from "../read-access";

/** The queue: a row opens its item in the quick view (`?peek=<item id>`). */
export function ReviewTray({ scope }: { scope: ReviewScope }) {
  const { t } = useTranslation();
  const peek = usePeek();
  const controller = useTableUrlState(REVIEW_TABLE);
  const query = useQuery(reviewListOptions(scope, reviewTableQuery(controller.state)));
  return (
    <>
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("reviews.workspace.title")}
        columns={useReviewColumns()}
        controller={controller}
        getRowId={(row) => row.id}
        data={operationTableData(query, controller.state.page, REVIEW_PAGE_SIZE)}
        rowLink={(row) => peek.linkFor(row.id)}
      />
    </>
  );
}
