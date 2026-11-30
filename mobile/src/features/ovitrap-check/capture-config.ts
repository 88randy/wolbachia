import type { Catalog, Rules } from "./types.ts";

/**
 * What a capture needs to ask its questions: the rules and the lists of findings and paddle types.
 * A 304 or a failed download never counts: only a stored body does.
 */
export function hasCaptureConfig(config: {
  readonly catalog: Catalog | null;
  readonly rules: Rules | null;
}): boolean {
  const { catalog, rules } = config;
  return Boolean(rules && catalog?.findings.length && catalog.paddleTypes.length);
}
