import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { ListPage } from "../../components/kit/ListPage";
import { QuickViewButton } from "../../components/kit/QuickViewButton";
import { usePeek } from "../../components/kit/use-peek";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { pageTableData } from "../../data-table/table-data";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { useSessionIdentity } from "../../session/use-session-identity";
import { ReleaseQuickView } from "./ReleaseQuickView";
import { ReleasesMap } from "./ReleasesMap";
import { ReleasesInReview } from "./ReleasesInReview";
import { ReleasesActions } from "./ReleasesActions";
import { RELEASES_PAGE_SIZE, RELEASES_TABLE, releasesOptions } from "./releases-query";
import type { Release } from "./releases-query";
import { useReleaseColumns } from "./use-release-columns";

const getReleaseId = (row: Release): string => row.id;

/**
 * W46, releases on the list template. Accepted releases and the ones still in review, newest
 * first; a row opens its quick view, the code opens the release. Paging and order on the server.
 */
export function W46Page() {
  const { t } = useTranslation();
  const peek = usePeek();
  const controller = useTableUrlState(RELEASES_TABLE);
  const query = useQuery(releasesOptions(useApiClient(), useSessionIdentity(), controller.state));
  return (
    <ListPage
      title={t("releases.records.title")}
      actions={<ReleasesActions />}
      views={<ReleasesInReview />}
      quickView={<ReleaseQuickView rows={query.data?.results ?? []} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <DataTable
          caption={t("releases.records.caption")}
          columns={useReleaseColumns()}
          getRowId={getReleaseId}
          controller={controller}
          data={pageTableData(query, controller.state.page, RELEASES_PAGE_SIZE)}
          rowLink={(row) => peek.linkFor(row.code)}
          rowActions={(row) => <QuickViewButton code={row.code} />}
        />
        <ReleasesMap rows={query.data?.results ?? []} />
      </div>
    </ListPage>
  );
}
