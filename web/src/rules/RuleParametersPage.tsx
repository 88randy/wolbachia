import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import { ListPage } from "../components/kit/ListPage";
import { OpenRecordLink } from "../components/kit/OpenRecordLink";
import { QuickViewButton } from "../components/kit/QuickViewButton";
import { QuickViewRows } from "../components/kit/QuickViewRows";
import { usePeek } from "../components/kit/use-peek";
import { useApiClient } from "../api/ApiClientProvider";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { buttonVariants } from "../ui/button-variants";
import { useParameterLabels } from "./parameter-labels";
import { parametersQueryOptions } from "./rules-query";
import type { RuleParameter } from "./rules-query";
import { PARAMETERS_PAGE_SIZE, PARAMETERS_TABLE } from "./rules-table";
import { useParameterColumns } from "./use-parameter-columns";
import { useParameterFacts } from "./use-parameter-facts";

const getParameterKey = (parameter: RuleParameter): string => parameter.key;

function ParameterFacts({ parameter }: { parameter: RuleParameter }) {
  return <FactList facts={useParameterFacts(parameter)} />;
}

function ParameterQuickView(props: { rows?: RuleParameter[]; isLoading: boolean }) {
  const { t } = useTranslation();
  const labels = useParameterLabels();
  return (
    <QuickViewRows kind={t("rules.detail.kind")} codeOf={getParameterKey} {...props}>
      {(parameter) => ({
        description: labels.name(parameter.key),
        content: <ParameterFacts parameter={parameter} />,
        actions: (
          <OpenRecordLink
            link={{ to: "/settings/rule-parameters/$key", params: { key: parameter.key } }}
          />
        ),
      })}
    </QuickViewRows>
  );
}

function BandsLink() {
  const { t } = useTranslation();
  return (
    <Link to="/settings/entomology-bands" className={buttonVariants({ variant: "secondary" })}>
      {t("rules.bands.title")}
    </Link>
  );
}

/**
 * W62, the list: every rule parameter of the organization with the value in force now. A row
 * opens its quick view; the name opens the parameter, where a new version is made.
 */
export function RuleParametersPage() {
  const { t } = useTranslation();
  const controller = useTableUrlState(PARAMETERS_TABLE);
  const query = useQuery(
    parametersQueryOptions(useApiClient(), useSessionIdentity(), controller.state),
  );
  const canReadBands = useCan()("entomology_band_version.read");
  const peek = usePeek();
  return (
    <ListPage
      title={t("rules.page.title")}
      description={t("rules.page.hint")}
      actions={canReadBands ? <BandsLink /> : undefined}
      quickView={<ParameterQuickView rows={query.data?.results} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("rules.table.caption")}
        columns={useParameterColumns()}
        getRowId={getParameterKey}
        controller={controller}
        data={pageTableData(query, controller.state.page, PARAMETERS_PAGE_SIZE)}
        rowLink={(parameter) => peek.linkFor(parameter.key)}
        rowActions={(parameter) => <QuickViewButton code={parameter.key} />}
      />
    </ListPage>
  );
}
