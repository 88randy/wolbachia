import { Section } from "./Section";
import { ShortcutList } from "./ShortcutList";
import type { AreaShortcut } from "./ShortcutList";

export type { AreaShortcut };

/** The area's other screens as a compact two-column link grid under the inbox. */
export function AreaShortcuts({ title, items }: { title: string; items: readonly AreaShortcut[] }) {
  if (items.length === 0) return null;
  return (
    <Section title={title} inset="flush">
      <ShortcutList items={items} columns={2} />
    </Section>
  );
}
