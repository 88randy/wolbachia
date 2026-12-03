import type { ReactNode } from "react";
import { PageHeader } from "./PageHeader";
import { Section } from "./Section";
import { ShortcutList } from "./ShortcutList";
import type { AreaShortcut } from "./ShortcutList";

export interface AreaIndexProps {
  title: string;
  description?: ReactNode;
  /** Heading of the section list (screen readers and the card title). */
  sectionsTitle: string;
  /** Only the sections this profile may open, each with its status when a read provides one. */
  sections: readonly AreaShortcut[];
}

/**
 * Body of the index variant of the area home (Settings, public portal): header and one clean list
 * of sections with their status, no strip and no inbox. `AreaHome variant="index"` puts it in the
 * page column; the public portal renders it inside its own layout.
 */
export function AreaIndex({ title, description, sectionsTitle, sections }: AreaIndexProps) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Section title={sectionsTitle} inset="flush">
        <ShortcutList items={sections} />
      </Section>
    </>
  );
}
