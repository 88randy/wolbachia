import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useApiClient } from "../api/ApiClientProvider";
import { invalidateOrgScoped, orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";
import { reportSessionError } from "../session/session-events";
import { useSessionIdentity } from "../session/use-session-identity";

export type HolidayVersion = Schemas["HolidayCalendarVersion"];
export type HolidayEntry = Schemas["HolidayEntry"];
export type HolidayBody = Schemas["HolidayCalendarWriteRequest"];

export const HOLIDAYS_RESOURCE = "holidays";
export const ORGANIZATION_UPDATE = "organization.update";

interface HolidayScope {
  client: ApiClient;
  identity: SessionIdentity;
}

export function useHolidayScope(): HolidayScope {
  return { client: useApiClient(), identity: useSessionIdentity() };
}

/** `GET /holiday-calendars/`: the organization's country sets (read-only) and its overlays. */
export function organizationHolidaysOptions({ client, identity }: HolidayScope) {
  return orgScopedQueryOptions(identity, {
    key: [HOLIDAYS_RESOURCE, "organization"],
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/holiday-calendars/", { signal })),
  });
}

/** `GET /platform/holiday-calendars/?country=`: the in-force set of each year of a country. */
export function countryHolidaysOptions({ client, identity }: HolidayScope, country: string) {
  return orgScopedQueryOptions(identity, {
    key: [HOLIDAYS_RESOURCE, "country", country],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/platform/holiday-calendars/", {
          params: { query: { country } },
          signal,
        }),
      ),
  });
}

/** The failure line of a save: a stale revision asks to reload, anything else to retry. */
export function saveFailureKey(error: unknown): MessageKey {
  if (error instanceof ApiError && error.code === "holiday_calendar_conflict") {
    return "holidays.error.conflict";
  }
  if (error instanceof ApiError && error.status === 400) return "holidays.error.invalid";
  return "holidays.error.failed";
}

/** One save = one new revision; `country` set means the platform country set. */
export function useSaveHolidays(country?: string) {
  const { client } = useHolidayScope();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (body: HolidayBody) =>
      unwrap(
        country === undefined
          ? await client.POST("/api/v1/holiday-calendars/", { body })
          : await client.POST("/api/v1/platform/holiday-calendars/", {
              body: { ...body, country },
            }),
      ),
    onSuccess: () => {
      void invalidateOrgScoped(cache, HOLIDAYS_RESOURCE);
    },
    onError: (error) => {
      reportSessionError(error, cache);
    },
  });
}
