import { useTranslation } from "react-i18next";
import type { AreaDef } from "./area-def";
import { AreaHomeView } from "./AreaHomeView";
import { useAreaHome } from "./use-area-home";

/** A count-based area home from its definition (stages, inbox sources, shortcuts). */
export function AreaHomeScreen({ def }: { def: AreaDef }) {
  const { t } = useTranslation();
  const { stages, inbox, shortcuts } = useAreaHome(def);
  return (
    <AreaHomeView
      id={def.id}
      title={t(def.titleKey)}
      description={t(def.descriptionKey)}
      stripLabel={t(def.stripKey)}
      stages={stages}
      inbox={inbox}
      shortcuts={shortcuts}
    />
  );
}
