import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useApiClient } from "../../api/ApiClientProvider";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { can } from "../../session/can";
import { useMe } from "../../session/use-me";
import { useSessionIdentity } from "../../session/use-session-identity";
import {
  INDICATOR_PERMISSION,
  INDICATORS,
  comparisonOptions,
  comparisonTable,
  requestOf,
} from "./comparison-query";

/** Only the indicators the profile may read; the request lives in the URL table state. */
export function useLaboratoryComparison() {
  const me = useMe();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const allowed = useMemo(
    () => INDICATORS.filter((indicator) => can(me, INDICATOR_PERMISSION[indicator])),
    [me],
  );
  const table = useMemo(() => comparisonTable(allowed), [allowed]);
  const controller = useTableUrlState(table);
  const request = requestOf(controller.state, allowed);
  const query = useQuery({
    ...comparisonOptions(client, identity, request),
    enabled: identity.isSettled && allowed.length > 0,
  });
  return { controller, request, query };
}
