import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarDays, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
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
import { buttonVariants } from "../ui/button-variants";
import { PLATFORM_PAGE_SIZE, PLATFORM_TABLE, platformListOptions } from "./platform-queries";
import type { PlatformOrganization } from "./platform-queries";
import { useOrganizationColumns, useOrganizationRowFacts } from "./use-organization-columns";
import { usePlatformScope } from "./use-platform";

const slugOf = (row: PlatformOrganization) => row.slug;

function RowFacts({ row }: { row: PlatformOrganization }) {
  return <FactList facts={useOrganizationRowFacts(row)} />;
}

function OrganizationQuickView(props: { rows?: PlatformOrganization[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <QuickViewRows kind={t("platform.detail.kind")} codeOf={slugOf} {...props}>
      {(row) => ({
        status: (
          <StatusBadge domain="organization" state={row.is_active ? "active" : "suspended"} />
        ),
        content: <RowFacts row={row} />,
        actions: <OpenRecordLink link={{ to: "/platform/$slug", params: { slug: row.slug } }} />,
      })}
    </QuickViewRows>
  );
}

function NewOrganizationLink() {
  const { t } = useTranslation();
  return (
    <Link to="/platform/new-organization" className={buttonVariants({ variant: "primary" })}>
      <Plus aria-hidden="true" className="size-4" />
      {t("platform.list.new")}
    </Link>
  );
}

function HolidayCalendarsLink() {
  const { t } = useTranslation();
  return (
    <Link to="/platform/holiday-calendars" className={buttonVariants({ variant: "secondary" })}>
      <CalendarDays aria-hidden="true" className="size-4" />
      {t("holidays.platform.title")}
    </Link>
  );
}

function PageActions() {
  return (
    <>
      <HolidayCalendarsLink />
      <NewOrganizationLink />
    </>
  );
}

/** Organizations of the platform: search, status tabs, a row opens its quick view. */
export function OrganizationsPage() {
  const { t } = useTranslation();
  const scope = usePlatformScope();
  const peek = usePeek();
  const controller = useTableUrlState(PLATFORM_TABLE);
  const query = useQuery({
    ...platformListOptions(scope, controller.state),
    enabled: scope.identity.isSettled,
  });
  return (
    <ListPage
      title={t("platform.list.title")}
      description={t("platform.list.description")}
      actions={<PageActions />}
      quickView={<OrganizationQuickView rows={query.data?.results} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("platform.list.caption")}
        columns={useOrganizationColumns()}
        getRowId={slugOf}
        rowLink={(row) => peek.linkFor(row.slug)}
        rowActions={(row) => <QuickViewButton code={row.slug} />}
        controller={controller}
        data={pageTableData(query, controller.state.page, PLATFORM_PAGE_SIZE)}
      />
    </ListPage>
  );
}
