import { useTranslation } from "react-i18next";
import { useAreaReads } from "../area-home/use-area-reads";
import { useShortcuts } from "../area-home/use-area-home";
import { AreaHome } from "../components/kit/AreaHome";
import { useFormatNumber } from "../format/use-formatters";
import { SETTINGS_SECTIONS, SETTINGS_STATUS } from "./settings-sections";

/** Settings (issue 450): the index variant, one row per administration screen with its status. */
export function SettingsPage() {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const sections = useShortcuts(SETTINGS_SECTIONS);
  // Only the statuses of sections this profile can open are read.
  const reads = sections.flatMap((section) => SETTINGS_STATUS[section.id] ?? []);
  const values = useAreaReads("settings", reads);
  return (
    <AreaHome
      variant="index"
      title={t("shell.nav.settings")}
      description={t("hub.settings.description")}
      sectionsTitle={t("kit.area.sections")}
      sections={sections.map((section) => {
        const read = SETTINGS_STATUS[section.id];
        const count = read && values.get(read.key)?.data;
        return typeof count === "number"
          ? { ...section, status: `${t("hub.settingsHome.active")}: ${formatNumber(count)}` }
          : section;
      })}
    />
  );
}
