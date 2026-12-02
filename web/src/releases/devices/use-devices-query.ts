import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../../api/ApiClientProvider";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { useSessionIdentity } from "../../session/use-session-identity";
import { DEVICES_TABLE, devicesOptions } from "./devices-query";

/** W47 table state in the address bar and its server page. */
export function useDevicesQuery() {
  const controller = useTableUrlState(DEVICES_TABLE);
  const query = useQuery(devicesOptions(useApiClient(), useSessionIdentity(), controller.state));
  return { controller, query };
}
