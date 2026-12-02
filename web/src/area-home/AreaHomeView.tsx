import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AreaHome } from "../components/kit/AreaHome";
import { AreaScan } from "../components/kit/AreaScan";
import { AreaShortcuts } from "../components/kit/AreaShortcuts";
import { Inbox } from "../components/kit/Inbox";
import type { AreaShortcut } from "../components/kit/ShortcutList";
import { Stack } from "../components/kit/Stack";
import { StatusStrip } from "../components/kit/StatusStrip";
import type { Stage } from "../components/kit/StatusStrip";

export interface AreaHomeViewProps {
  title: string;
  description?: ReactNode;
  stripLabel: string;
  stages: readonly Stage[];
  /** The pending inbox (full width); an area without a pending read shows only its screens. */
  inbox?: ComponentProps<typeof Inbox> | undefined;
  /** The area's other screens, as a two-column link grid under the inbox. */
  shortcuts: readonly AreaShortcut[];
  /** A line between the strip and the inbox (a support contact, the next step of the week). */
  notice?: ReactNode;
}

/** Every area home on the one template: scan button, strip, inbox and the area's other screens. */
export function AreaHomeView(props: AreaHomeViewProps) {
  const { title, description, stripLabel, stages, inbox, shortcuts, notice } = props;
  const { t } = useTranslation();
  return (
    <AreaHome
      title={title}
      description={description}
      commandBar={<AreaScan />}
      strip={
        <>
          {stages.length > 0 && <StatusStrip label={stripLabel} stages={stages} />}
          {notice}
        </>
      }
    >
      <Stack gap="lg">
        {inbox && <Inbox {...inbox} />}
        <AreaShortcuts title={t("kit.area.screens")} items={shortcuts} />
      </Stack>
    </AreaHome>
  );
}
