import type { SqlExecutor, SqlStatement, SqlValue } from "./sql.ts";

const MAP_WRITE =
  /^\s*(?:INSERT(?:\s+OR\s+\w+)?\s+INTO|UPDATE|DELETE\s+FROM)\s+(?:outbox_event|ovitrap_draft|ovitrap_capture|lifecycle_draft|lifecycle_capture|release_draft)\b/i;

/** Invalidates read models after SQLite commits; failed writes and reads publish nothing. */
export class ObservableSqlExecutor implements SqlExecutor {
  readonly #db: SqlExecutor;
  readonly #listeners = new Set<() => void>();
  constructor(db: SqlExecutor) {
    this.#db = db;
  }
  subscribeChanges = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  async query(sql: string, params: readonly SqlValue[] = []) {
    const rows = await this.#db.query(sql, params);
    if (MAP_WRITE.test(sql)) this.#publish();
    return rows;
  }
  async runAtomically(statements: readonly SqlStatement[]): Promise<void> {
    await this.#db.runAtomically(statements);
    if (statements.some(({ sql }) => MAP_WRITE.test(sql))) this.#publish();
  }
  #publish(): void {
    for (const listener of this.#listeners) {
      try {
        listener();
      } catch (error) {
        console.warn("database.observer_error", error instanceof Error ? error.name : "unknown");
      }
    }
  }
}
