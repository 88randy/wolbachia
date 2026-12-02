import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "../components/kit/FormSheet";
import { ListPage } from "../components/kit/ListPage";
import { useApiClient } from "../api/ApiClientProvider";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { Button } from "../ui/Button";
import { EntomologyBandVersionForm } from "./EntomologyBandVersionForm";
import {
  BAND_CREATE,
  BAND_PAGE_SIZE,
  BAND_TABLE,
  bandVersionsOptions,
} from "./entomology-bands-query";
import { useBandColumns } from "./use-band-columns";

/** "Publicar una versión" opens the form in a side panel; the list keeps its filters. */
function NewBandVersion() {
  const { t } = useTranslation();
  const identity = useSessionIdentity();
  return (
    <FormSheet
      title={t("rules.bands.newVersion")}
      trigger={
        <Button leadingIcon={<Plus aria-hidden="true" />}>{t("rules.bands.newVersion")}</Button>
      }
    >
      <EntomologyBandVersionForm
        key={`${identity.userId}:${identity.organizationSlug}:${identity.authorization ?? ""}`}
      />
    </FormSheet>
  );
}

/** W62 companion: immutable band versions, with no scientific threshold defaults. */
export function EntomologyBandsPage() {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const controller = useTableUrlState(BAND_TABLE);
  const query = useQuery(bandVersionsOptions({ client, identity }, controller.state));
  const canCreate = useCan()(BAND_CREATE);
  return (
    <ListPage
      title={t("rules.bands.title")}
      description={t("rules.bands.description")}
      actions={canCreate ? <NewBandVersion /> : undefined}
      footnote={canCreate ? undefined : t("rules.bands.readOnly")}
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("rules.bands.history")}
        columns={useBandColumns()}
        getRowId={(row) => row.id}
        controller={controller}
        data={pageTableData(query, controller.state.page, BAND_PAGE_SIZE)}
      />
    </ListPage>
  );
}
