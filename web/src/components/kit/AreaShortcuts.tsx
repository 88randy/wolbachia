import { Section } from "./Section";
import { ShortcutList } from "./ShortcutList";
import type { AreaShortcut } from "./ShortcutList";

export type { AreaShortcut };

/** A compact list of the area's other screens, for the side column of an area home. */
export function AreaShortcuts({ title, items }: { title: string; items: readonly AreaShortcut[] }) {
  if (items.length === 0) return null;
  return (
    <Section title={title} inset="flush">
      <ShortcutList items={items} />
    </Section>
  );
}
