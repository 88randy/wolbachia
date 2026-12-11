import { ApiError } from "@wolbachia/api-client";

/** The first field error code of a rejected request, if the server sent one. */
export function fieldCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const first = Object.values(error.envelope?.fields ?? {})[0];
  return first?.[0]?.code;
}
