import type { ShortcutDef } from "./area-def";

type Key = ShortcutDef["labelKey"];

/** A screen of the area for the shortcut list: shown with any of its permissions. */
export function shortcut(
  id: string,
  permissions: readonly string[],
  [to, labelKey, descriptionKey]: readonly [ShortcutDef["link"]["to"], Key, Key],
): ShortcutDef {
  return { id, permissions, labelKey, descriptionKey, link: { to } };
}
