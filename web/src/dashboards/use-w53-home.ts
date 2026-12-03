import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import type { Stage } from "../components/kit/StatusStrip";
import { useFormatNumber } from "../format/use-formatters";
import { useOrganizationTimeZone } from "../format/use-time-zone";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { w53Options } from "./w53-query";
import { currentW53Week, W53_DEFAULT_VIEW } from "./w53-state";

/**
 * The entomology stage of the dashboards home: positive ovitraps of the current epi week, read
 * with the query W53 opens with (same key, same cache). `undefined` without the permission.
 */
export function useW53Home(allowed: boolean): Stage | undefined {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const identity = useSessionIdentity();
  const convention = useMe().organization?.epi_week ?? "iso";
  const week = currentW53Week(useOrganizationTimeZone(), convention);
  const query = useQuery({
    ...w53Options(useApiClient(), identity, { ...W53_DEFAULT_VIEW, week }),
    enabled: identity.isSettled && allowed,
  });
  if (!allowed) return undefined;
  const totals = query.data?.totals;
  return {
    id: "entomology",
    label: t("hub.dashHome.positive"),
    unit: t("hub.dashHome.unitOvitraps"),
    link: { to: "/dashboards/entomology" },
    value: totals?.positive,
    sub: totals && `${t("hub.dashHome.counted")}: ${formatNumber(totals.counted)}`,
    error: query.isError
      ? { label: t("kit.strip.retry"), onRetry: () => void query.refetch() }
      : undefined,
  };
}
