import { Link, useParams, useSearch } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";
import { drillOriginSearch } from "./drilldown-search";

interface BagLinkProps {
  reading: Schemas["Reading"];
  point: string;
  pointCode: string;
  week: string;
}

export function DrillBagLink({ reading, point, pointCode, week }: BagLinkProps) {
  const { t } = useTranslation();
  const canReadCount = useCan()("egg_count.read");
  const { blockCode = "" } = useParams({ strict: false });
  const search = drillOriginSearch(useSearch({ strict: false }), week);
  const bag = reading.bag_code;
  if (!bag || !canReadCount) return t(bag ? "analytics.w53.permissionHint" : "analytics.w53.noBag");
  return (
    <Link
      to="/dashboards/entomology/counts"
      search={{
        ...search,
        point,
        point_code: pointCode,
        block_code: blockCode,
        reading: reading.id,
        reading_time: reading.device_time,
        code: bag,
      }}
      className="inline-flex min-h-8 items-center text-action-strong underline"
    >
      {t("analytics.w53.viewBag", { code: bag })}
    </Link>
  );
}
