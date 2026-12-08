import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { INCLUDE_VOIDED_PARAM } from "../../data-table/table-state";
import { useFormatNumber } from "../../format/use-formatters";
import type { LarvalDashboard } from "./larval-dashboard-query";

const LINK = "text-action underline underline-offset-2 hover:text-action-strong";

/** Live and voided surveys of the window, each linking to the list that holds them. */
export function LarvalCounts({ data }: { data: LarvalDashboard }) {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const filters = data.figures.ipp.link_filters;
  return (
    <span className="flex flex-wrap gap-x-3">
      <Link to="/lab/larval-surveys" search={filters} className={LINK}>
        {t("larval.dashboard.surveys")}: {formatNumber(data.surveys)}
      </Link>
      <Link
        to="/lab/larval-surveys"
        search={{ ...filters, [INCLUDE_VOIDED_PARAM]: "true" }}
        className={LINK}
      >
        {t("larval.dashboard.voided")}: {formatNumber(data.voided)}
      </Link>
    </span>
  );
}
