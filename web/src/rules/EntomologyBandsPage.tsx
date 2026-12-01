import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { ListPage } from "../components/templates/ListPage";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { useDocumentTitle } from "../shell/use-document-title";
import { InlineNotice } from "../ui/InlineNotice";
import { EntomologyBandVersionForm } from "./EntomologyBandVersionForm";
import {
  BAND_CREATE,
  BAND_PAGE_SIZE,
  BAND_TABLE,
  bandVersionsOptions,
} from "./entomology-bands-query";
import { useBandColumns } from "./use-band-columns";

/** W62 companion: immutable configuration only, with no scientific threshold defaults. */
export function EntomologyBandsPage() {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const controller = useTableUrlState(BAND_TABLE);
  const query = useQuery(bandVersionsOptions({ client, identity }, controller.state));
  const canCreate = useCan()(BAND_CREATE);
  useDocumentTitle(t("rules.bands.title"));
  return (
    <ListPage title={t("rules.bands.title")} description={t("rules.bands.description")}>
      {canCreate ? (
        <EntomologyBandVersionForm
          key={`${identity.userId}:${identity.organizationSlug}:${identity.authorization ?? ""}`}
        />
      ) : (
        <InlineNotice>
          <p>{t("rules.bands.readOnly")}</p>
        </InlineNotice>
      )}
      <FilterBar controller={controller} />
      <DataTable
        caption={t("rules.bands.history")}
        columns={useBandColumns()}
        getRowId={(row) => row.id}
        controller={controller}
        data={pageTableData(query, controller.state.page, BAND_PAGE_SIZE)}
      />
    </ListPage>
  );
}
