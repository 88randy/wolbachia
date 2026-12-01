import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { TableQueryConfig, TableState } from "../data-table/table-types";
import { FLEET_PAGE_SIZE } from "./fleet-table";
import { assertFleetRead, fleetScopedOptions } from "./use-fleet-scope";
import type { FleetRecordScope } from "./use-fleet-scope";

export type MotorcycleUse = Schemas["MotorcycleUseHistory"];
export const USES_PREFIX = "use_";
export const USES_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: FLEET_PAGE_SIZE,
  supportsVoided: false,
  sortableIds: [],
  filters: [],
};

/** Segments of shifts that used this motorcycle; the server scopes them to what the user may read. */
export function fleetUsesOptions(scope: FleetRecordScope, motorcycle: string, state: TableState) {
  return fleetScopedOptions(
    scope,
    ["fleet", "uses", motorcycle, state.page],
    async ({ signal }) => {
      assertFleetRead(scope, signal);
      const page = unwrap(
        await scope.client.GET("/api/v1/motorcycles/{id}/uses/", {
          params: {
            path: { id: motorcycle },
            query: { page: state.page, page_size: FLEET_PAGE_SIZE },
          },
          signal,
        }),
      );
      if (page.results.some((row) => row.motorcycle !== motorcycle))
        throw new Error("Unproved motorcycle use parent");
      return page;
    },
  );
}
