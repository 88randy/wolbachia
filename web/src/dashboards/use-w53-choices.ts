import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { centersOptions } from "../centers/centers-query";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { useW53Quadrants } from "./use-w53-quadrants";

/** Existing scoped pickers supply display labels; data access remains permission-driven. */
export function useW53Choices(center: string) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const can = useCan();
  const { t } = useTranslation();
  const centers = useQuery({
    ...centersOptions(client, identity),
    enabled: identity.isSettled && can("center.read"),
  });
  const quadrants = useW53Quadrants(center);
  const all = { value: "", label: t("analytics.filters.all") };
  return {
    canReadCenters: can("center.read"),
    canReadQuadrants: quadrants.canRead,
    centers: [all, ...(centers.data ?? []).map((item) => ({ value: item.id, label: item.name }))],
    quadrants: [all, ...quadrants.choices],
  };
}
