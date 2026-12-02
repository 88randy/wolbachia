export interface Notice {
  readonly id: string;
  readonly kind: string;
  readonly code: string;
  /** Only technical identifiers (UUIDs): the API never sends prose. */
  readonly params: Readonly<Record<string, string>>;
  readonly createdAt: string;
  readonly readAt: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readParams(value: unknown): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, entry] of Object.entries(record(value) ?? {})) {
    if (typeof entry === "string") params[key] = entry;
  }
  return params;
}

function isInstant(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

/**
 * Reads one notification of the courier feed. A malformed row is dropped (null) instead of
 * failing the page: notices are hints, never the work queue.
 */
export function readNotice(value: unknown): Notice | null {
  const row = record(value);
  if (row === null) return null;
  const { id, kind, code, created_at: createdAt, read_at: readAt } = row;
  const isText = [id, kind, code].every((entry) => typeof entry === "string");
  if (!isText || !isInstant(createdAt) || (readAt !== null && typeof readAt !== "string")) {
    return null;
  }
  return {
    id: id as string,
    kind: kind as string,
    code: code as string,
    params: readParams(row.params),
    createdAt,
    readAt: readAt,
  };
}
