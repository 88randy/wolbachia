const PREFIX = "wolbachia:list-search:";

/** Remembers the last search (filters, sorting, paging) of each path for the session only. */
export function rememberSearch(pathname: string, search: Record<string, unknown>): void {
  try {
    if (Object.keys(search).length === 0) window.sessionStorage.removeItem(PREFIX + pathname);
    else window.sessionStorage.setItem(PREFIX + pathname, JSON.stringify(search));
  } catch (error) {
    console.warn("Could not retain the list search", error);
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
