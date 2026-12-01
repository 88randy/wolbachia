import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useSessionIdentity } from "../session/use-session-identity";
import { useCan } from "../session/use-can";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useDocumentTitle } from "../shell/use-document-title";
import page from "../styles/page.module.css";
import { parametersQueryOptions } from "./rules-query";
import type { RuleParameter } from "./rules-query";
import { PARAMETERS_PAGE_SIZE, PARAMETERS_TABLE } from "./rules-table";
import styles from "./rules.module.css";
import { useParameterColumns } from "./use-parameter-columns";

const getParameterKey = (parameter: RuleParameter): string => parameter.key;

/**
 * W62, the list: every rule parameter of the organization with the value in force now. Built on
 * the shared `FilterBar` and `DataTable` (the address holds the page). It only reads: a new
 * version is made on the page of each parameter.
 */
export function RuleParametersPage() {
  const { t } = useTranslation();
  useDocumentTitle(t("rules.page.title"));
  const client = useApiClient();
  const controller = useTableUrlState(PARAMETERS_TABLE);
  const identity = useSessionIdentity();
  const query = useQuery(parametersQueryOptions(client, identity, controller.state));
  const canReadBands = useCan()("entomology_band_version.read");
  return (
    <section className={page.page}>
      <h1 className={page.title}>{t("rules.page.title")}</h1>
      <p className={styles.hint}>{t("rules.page.hint")}</p>
      {canReadBands && (
        <Link to="/settings/entomology-bands" className="text-action underline">
          {t("rules.bands.title")}
        </Link>
      )}
      <div className={styles.content}>
        <FilterBar controller={controller} />
        <DataTable
          caption={t("rules.table.caption")}
          columns={useParameterColumns()}
          getRowId={getParameterKey}
          controller={controller}
          data={pageTableData(query, controller.state.page, PARAMETERS_PAGE_SIZE)}
        />
      </div>
    </section>
  );
}
