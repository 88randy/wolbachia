import type { ReadContext, ValueRead } from "./area-def";

/** The total of a page-numbered list asked for one row: the hub never downloads records. */
export function total(
  key: string,
  read: (context: ReadContext) => Promise<{ count: number }>,
): ValueRead {
  return { key, read: async (context) => (await read(context)).count };
}

/**
 * A cursor list has no total: its first page is exact only when there is no next page. Otherwise
 * the figure is `null` and the stage shows "—" with the reason (never a guessed number).
 */
export function cursorTotal(
  key: string,
  read: (context: ReadContext) => Promise<{ results: readonly unknown[]; next?: string | null }>,
): ValueRead {
  return {
    key,
    read: async (context) => {
      const page = await read(context);
      return page.next ? null : page.results.length;
    },
  };
}
