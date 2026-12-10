import type { MessageKey } from "@wolbachia/i18n";
import { useMe } from "../session/use-me";
import type { Person } from "./users-query";

/** The texts of one national ID type (#462). */
export interface NationalIdKeys {
  label: MessageKey;
  hidden: MessageKey;
  mask: MessageKey;
  none: MessageKey;
  logged: MessageKey;
  failed: MessageKey;
}

const RFC_KEYS = {
  label: "users.column.rfc",
  hidden: "users.rfc.hidden",
  mask: "users.rfc.mask",
  none: "users.rfc.none",
  logged: "users.rfc.logged",
  failed: "users.rfc.failed",
} as const satisfies NationalIdKeys;

const GENERIC_KEYS = {
  label: "users.nationalId.generic",
  hidden: "users.nationalId.hidden",
  mask: "users.nationalId.mask",
  none: "users.nationalId.none",
  logged: "users.nationalId.logged",
  failed: "users.nationalId.failed",
} as const satisfies NationalIdKeys;

/** Types with their own texts; any other type the backend adds uses the generic ones. */
const KEYS_BY_TYPE: Readonly<Record<string, NationalIdKeys | undefined>> = { "MX-RFC": RFC_KEYS };

export function nationalIdKeys(type: string): NationalIdKeys {
  return KEYS_BY_TYPE[type] ?? GENERIC_KEYS;
}

/** The organization's national ID type code; null means its country has none (field hidden). */
export function useNationalIdType(): string | null {
  return useMe().organization?.national_id_type?.code ?? null;
}

/** A file holds the organization's type; an RFC row not yet backfilled reports only `has_rfc`. */
export function hasNationalId(person: Person, type: string): boolean {
  return person.national_id_type === type || (type === "MX-RFC" && person.has_rfc);
}
