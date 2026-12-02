import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AreaHome } from "../components/kit/AreaHome";
import { AreaScan } from "../components/kit/AreaScan";
import { AreaShortcuts } from "../components/kit/AreaShortcuts";
import { Inbox } from "../components/kit/Inbox";
import type { AreaShortcut } from "../components/kit/ShortcutList";
import { StatusStrip } from "../components/kit/StatusStrip";
import type { Stage } from "../components/kit/StatusStrip";

export interface AreaHomeViewProps {
  id: string;
  title: string;
  description?: ReactNode;
  stripLabel: string;
  stages: readonly Stage[];
  /** The pending inbox; an area without a pending read shows its screens in the main column. */
  inbox?: ComponentProps<typeof Inbox> | undefined;
  shortcuts: readonly AreaShortcut[];
  /** Title of the shortcut list; "Pantallas del área" by default. */
  shortcutsTitle?: string;
  /** A line between the strip and the inbox (a support contact). */
  notice?: ReactNode;
}

/** Every area home on the one template: scan bar, strip, inbox and the area's other screens. */
export function AreaHomeView(props: AreaHomeViewProps) {
  const { id, title, description, stripLabel, stages, inbox, shortcuts, notice } = props;
  const { t } = useTranslation();
  const screens = (
    <AreaShortcuts title={props.shortcutsTitle ?? t("kit.area.screens")} items={shortcuts} />
  );
  return (
    <AreaHome
      title={title}
      description={description}
      commandBar={<AreaScan id={`${id}-home-scan`} />}
      strip={
        <>
          {stages.length > 0 && <StatusStrip label={stripLabel} stages={stages} />}
          {notice}
        </>
      }
      aside={inbox && shortcuts.length > 0 ? screens : undefined}
    >
      {inbox ? <Inbox {...inbox} /> : screens}
    </AreaHome>
  );
}
