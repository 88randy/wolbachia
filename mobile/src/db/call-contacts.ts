import type { KvStore } from "./kv-store.ts";

/**
 * Last organization call numbers this phone downloaded (#327). Sign-out, session cleanup and shift
 * close never delete it: the emergency call must work while locked and offline. It holds the
 * organization's phones, not personal data.
 */
export const CALL_CONTACTS_KEY = "call_contacts";

/**
 * Remembers the `contacts` section of a rules snapshot. A snapshot without that section keeps the
 * previous numbers (a partial answer must not erase the safety line); a login as another
 * organization clears them with {@link forgetCallContacts} before its own rules arrive.
 */
export async function rememberCallContacts(
  kv: Pick<KvStore, "set">,
  snapshot: unknown,
): Promise<void> {
  if (typeof snapshot !== "object" || snapshot === null || !("contacts" in snapshot)) return;
  await kv.set(CALL_CONTACTS_KEY, JSON.stringify({ contacts: snapshot.contacts }));
}

export function forgetCallContacts(kv: Pick<KvStore, "set">): Promise<void> {
  return kv.set(CALL_CONTACTS_KEY, JSON.stringify({ contacts: null }));
}
