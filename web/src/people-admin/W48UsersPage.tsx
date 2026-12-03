import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { FactList } from "../components/kit/FactList";
import { ListPage } from "../components/kit/ListPage";
import { OpenRecordLink } from "../components/kit/OpenRecordLink";
import { QuickViewButton } from "../components/kit/QuickViewButton";
import { QuickViewRows } from "../components/kit/QuickViewRows";
import { StatusBadge } from "../components/kit/StatusBadge";
import { usePeek } from "../components/kit/use-peek";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useSessionIdentity } from "../session/use-session-identity";
import { NewUserButton } from "./NewUserButton";
import { usePeopleLookups } from "./use-people-lookups";
import type { PeopleLookups } from "./use-people-lookups";
import { usePersonFacts } from "./use-person-facts";
import { useUserColumns } from "./use-user-columns";
import { usersQueryOptions } from "./users-query";
import type { Person } from "./users-query";
import { USERS_PAGE_SIZE, USERS_TABLE } from "./users-table";

// shortcut: persons have no human code yet, so `?peek=` holds the user id (issue 451 gap, backend).
const idOf = (person: Person) => person.id;

function PersonFacts({ person, lookups }: { person: Person; lookups: PeopleLookups }) {
  return <FactList facts={usePersonFacts(person, lookups)} />;
}

function PersonQuickView(props: { rows?: Person[]; isLoading: boolean; lookups: PeopleLookups }) {
  const { t } = useTranslation();
  return (
    <QuickViewRows kind={t("users.record.kind")} codeOf={idOf} {...props}>
      {(person) => ({
        status: <StatusBadge domain="user" state={person.is_active ? "active" : "inactive"} />,
        title: person.display_name,
        content: <PersonFacts person={person} lookups={props.lookups} />,
        actions: <OpenRecordLink link={{ to: "/settings/users/$id", params: { id: person.id } }} />,
      })}
    </QuickViewRows>
  );
}

/** W48 users: who works in the organization, their profiles, center and status. */
export function W48UsersPage() {
  const { t } = useTranslation();
  const controller = useTableUrlState(USERS_TABLE);
  const query = useQuery(usersQueryOptions(useApiClient(), useSessionIdentity(), controller.state));
  const lookups = usePeopleLookups();
  const peek = usePeek();
  return (
    <ListPage
      title={t("users.page.title")}
      description={t("users.page.description")}
      actions={<NewUserButton />}
      footnote={t("users.page.retention")}
      quickView={
        <PersonQuickView rows={query.data?.results} isLoading={query.isLoading} lookups={lookups} />
      }
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("users.table.caption")}
        columns={useUserColumns(lookups)}
        getRowId={idOf}
        rowLink={(person) => peek.linkFor(person.id)}
        rowActions={(person) => <QuickViewButton code={person.id} />}
        controller={controller}
        data={pageTableData(query, controller.state.page, USERS_PAGE_SIZE)}
      />
    </ListPage>
  );
}
