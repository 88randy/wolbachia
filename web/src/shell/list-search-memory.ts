import { PEEK_PARAM } from "../data-table/table-state";

const PREFIX = "wolbachia:list-search:";

/**
 * Remembers the last search (filters, sorting, paging) of each path for the session only. The
 * open quick view (`?peek=`) is not part of it: coming back to the list never reopens a panel.
 */
export function rememberSearch(pathname: string, search: Record<string, unknown>): void {
  const kept = Object.fromEntries(Object.entries(search).filter(([key]) => key !== PEEK_PARAM));
  try {
    if (Object.keys(kept).length === 0) window.sessionStorage.removeItem(PREFIX + pathname);
    else window.sessionStorage.setItem(PREFIX + pathname, JSON.stringify(kept));
  } catch (error) {
    console.warn("Could not retain the list search", error);
  }
}

/** Forgets every remembered list search: they belong to one user in one organization. */
export function forgetListSearches(): void {
  try {
    const storage = window.sessionStorage;
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? "");
    keys
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => {
        storage.removeItem(key);
      });
  } catch (error) {
    console.warn("Could not forget the list searches", error);
  }
}

export function recalledSearch(pathname: string): Record<string, unknown> | undefined {
  try {
    const stored = window.sessionStorage.getItem(PREFIX + pathname);
    const parsed: unknown = stored ? JSON.parse(stored) : undefined;
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch (error) {
    console.warn("Could not read the list search", error);
    return undefined;
  }
}
