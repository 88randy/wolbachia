import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { drillOriginSearch } from "./drilldown-search";

interface TrailSelection {
  blockCode: string;
  pointLabel: string;
  origin: Record<string, string>;
  pointCode: string | undefined;
  reading: string | undefined;
  time: string | undefined;
  bagCode: string | undefined;
}

function breadcrumbEntries(selection: TrailSelection) {
  const { blockCode, pointCode, pointLabel, origin, reading, time, bagCode } = selection;
  const ancestor = {
    ...origin,
    point: pointCode ?? "",
    ...(reading ? { reading } : {}),
    ...(time ? { reading_time: time } : {}),
  };
  const crumbs = [
    { label: blockCode, search: pointCode ? origin : null },
    ...(pointCode ? [{ label: pointLabel, search: bagCode ? ancestor : null }] : []),
    ...(bagCode ? [{ label: bagCode, search: null }] : []),
  ];
  return { blockCode, crumbs };
}

/** Codes identify ancestors; readings use their recorded time because they have no human code. */
export function useDrillBreadcrumbs(week: string) {
  const search = useSearch({ strict: false });
  // In the side panel the block is `?peek=`; on the counts page it travels as `block_code`.
  const routeBlock = search["peek"];
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const blockCode = routeBlock ?? search["block_code"] ?? "";
  const pointCode = routeBlock ? search["point"] : search["point_code"];
  const origin = drillOriginSearch(search, week);
  const reading = search["reading"];
  const time = search["reading_time"];
  const pointLabel = [
    pointCode,
    reading && t("analytics.w53.reading"),
    time && Number.isFinite(Date.parse(time)) && format(time),
  ]
    .filter(Boolean)
    .join(" · ");
  return breadcrumbEntries({
    blockCode,
    pointCode,
    pointLabel,
    origin,
    reading,
    time,
    bagCode: search["code"],
  });
}
