import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import type { Fact } from "../components/kit/FactList";
import { QuickViewRows } from "../components/kit/QuickViewRows";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useFormatCalendarDate, useFormatNumber } from "../format/use-formatters";
import { useLanguage } from "../i18n/use-language";
import { EmptyValue } from "../ui/EmptyValue";
import { typeLabel } from "./activity-labels";
import type { CommunityActivity } from "./community-query";

function IncidentLink({ row }: { row: CommunityActivity }) {
  if (row.incident === null) return <EmptyValue />;
  return (
    <Link
      to="/incidents/$code"
      params={{ code: row.incident.code }}
      className="text-action hover:underline"
    >
      {row.incident.code}
    </Link>
  );
}

function useActivityFacts(row: CommunityActivity): Fact[] {
  const { t } = useTranslation();
  const formatDate = useFormatCalendarDate();
  const formatNumber = useFormatNumber();
  return [
    { id: "date", label: t("community.column.date"), value: formatDate(row.activity_date) },
    { id: "zone", label: t("community.column.zone"), value: row.zone_code },
    {
      id: "attendance",
      label: t("community.column.attendance"),
      value: formatNumber(row.attendance),
    },
    {
      id: "agreements",
      label: t("community.column.agreements"),
      value: row.agreements || <EmptyValue />,
    },
    { id: "incident", label: t("community.column.incident"), value: <IncidentLink row={row} /> },
    {
      id: "author",
      label: t("community.quickView.author"),
      value: row.created_by_name ?? <EmptyValue />,
    },
  ];
}

function ActivityFacts({ row }: { row: CommunityActivity }) {
  return <FactList facts={useActivityFacts(row)} />;
}

/** W52 quick view: the activity's facts beside the list (activities have no page of their own). */
export function ActivityQuickView(props: { rows?: CommunityActivity[]; isLoading: boolean }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  return (
    <QuickViewRows kind={t("community.quickView.kind")} codeOf={(row) => row.code} {...props}>
      {(row) => ({
        status: (
          <StatusBadge domain="communityActivity" state={row.is_voided ? "voided" : "active"} />
        ),
        description: typeLabel(row.type_snapshot, language),
        content: <ActivityFacts row={row} />,
      })}
    </QuickViewRows>
  );
}
