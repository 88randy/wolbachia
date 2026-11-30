import type { SqlExecutor, SqlStatement, SqlValue } from "./sql.ts";

const MAP_WRITE =
  /\b(?:INSERT(?:\s+OR\s+\w+)?\s+INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM|REPLACE\s+INTO)\s+(?:outbox_event|ovitrap_draft|ovitrap_capture|lifecycle_draft|lifecycle_capture|release_draft)\b/i;

function isMapWrite(sql: string): boolean {
  // Ignore literals/comments, then find DML even after a WITH clause.
  return MAP_WRITE.test(sql.replace(/'(?:''|[^'])*'|--[^\r\n]*|\/\*[\s\S]*?\*\//g, " "));
}

/** Invalidates read models after SQLite commits; failed writes and reads publish nothing. */
export class ObservableSqlExecutor implements SqlExecutor {
  readonly #db: SqlExecutor;
  readonly #listeners = new Set<() => void>();
  #isPublishPending = false;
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
    if (isMapWrite(sql)) this.#schedulePublish();
    return rows;
  }
  async runAtomically(statements: readonly SqlStatement[]): Promise<void> {
    await this.#db.runAtomically(statements);
    if (statements.some(({ sql }) => isMapWrite(sql))) this.#schedulePublish();
  }
  #schedulePublish(): void {
    if (this.#isPublishPending) return;
    this.#isPublishPending = true;
    queueMicrotask(() => {
      this.#isPublishPending = false;
      this.#publish();
    });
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
