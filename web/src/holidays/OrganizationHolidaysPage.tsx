import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { todayIn } from "../format/time-zone";
import { useOrganizationTimeZone } from "../format/use-time-zone";
import { useCan } from "../session/use-can";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { InlineNotice } from "../ui/InlineNotice";
import {
  organizationHolidaysOptions,
  ORGANIZATION_UPDATE,
  useHolidayScope,
} from "./holiday-queries";
import type { HolidayEntry, HolidayVersion } from "./holiday-queries";
import { HolidayRevisionSheet } from "./HolidayRevisionSheet";
import { HolidayYearSection } from "./HolidayYearSection";

interface YearView {
  year: number;
  national: readonly HolidayEntry[];
  local: HolidayVersion | null;
}

function yearsOf(
  national: readonly HolidayVersion[],
  local: readonly HolidayVersion[],
): YearView[] {
  const years = [...new Set([...national, ...local].map((version) => version.year))];
  return years
    .sort((a, b) => a - b)
    .map((year) => ({
      year,
      national: national.find((version) => version.year === year)?.dates ?? [],
      local: local.find((version) => version.year === year) ?? null,
    }));
}

/** Deadlines in business days need the national set of this year and the next one. */
function MissingYearsNotice({ national }: { national: readonly HolidayVersion[] }) {
  const { t } = useTranslation();
  const thisYear = Number(todayIn(useOrganizationTimeZone()).slice(0, 4));
  const missing = [thisYear, thisYear + 1].filter(
    (year) => !national.some((version) => version.year === year),
  );
  if (missing.length === 0) return null;
  return (
    <InlineNotice tone="warning">
      <p>{t("holidays.organization.missing", { years: missing.join(", ") })}</p>
    </InlineNotice>
  );
}

function LocalSheet({ year, local }: { year: number | null; local: HolidayVersion | null }) {
  const { t } = useTranslation();
  return (
    <HolidayRevisionSheet
      key={local?.id ?? String(year)}
      year={year}
      dates={local?.dates ?? []}
      revision={local?.revision ?? 0}
      trigger={t(year === null ? "holidays.action.newLocalYear" : "holidays.action.editLocal")}
    />
  );
}

function YearCard({ view, canEdit }: { view: YearView; canEdit: boolean }) {
  const rows = [
    ...view.national.map((entry) => ({ ...entry, source: "national" as const })),
    ...(view.local?.dates ?? []).map((entry) => ({ ...entry, source: "local" as const })),
  ];
  return (
    <HolidayYearSection
      year={view.year}
      version={view.local}
      rows={rows}
      actions={canEdit ? <LocalSheet year={view.year} local={view.local} /> : undefined}
    />
  );
}

function OrganizationYears({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation();
  const scope = useHolidayScope();
  const query = useQuery({
    ...organizationHolidaysOptions(scope),
    enabled: scope.identity.isSettled,
  });
  if (query.isError)
    return <ErrorState message={t("holidays.error.load")} onRetry={() => void query.refetch()} />;
  if (!query.data) return <CardSkeleton />;
  return (
    <>
      <MissingYearsNotice national={query.data.national} />
      {yearsOf(query.data.national, query.data.local).map((view) => (
        <YearCard key={view.year} view={view} canEdit={canEdit} />
      ))}
    </>
  );
}

/** W76: the organization's local holidays on top of its country's national set (#462 S5). */
export function OrganizationHolidaysPage() {
  const { t } = useTranslation();
  const canEdit = useCan()(ORGANIZATION_UPDATE);
  return (
    <ListPage
      title={t("holidays.organization.title")}
      description={t("holidays.organization.description")}
      actions={canEdit ? <LocalSheet year={null} local={null} /> : undefined}
    >
      <OrganizationYears canEdit={canEdit} />
    </ListPage>
  );
}
