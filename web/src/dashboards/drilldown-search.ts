import { readW53Filters, w53Search } from "./w53-state";

/** Drill tables own a separate page key, leaving the dashboard's return page intact. */
export const DRILL_URL_SCOPE = { prefix: "drill_" };

export function drillOriginSearch(search: Readonly<Record<string, unknown>>, week: string) {
  return w53Search(readW53Filters(search, week));
}
