import { GraduationCap, History } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { SettingsLinkRow } from "./SettingsLinkRow.tsx";
import { SettingsSection } from "./SettingsSection.tsx";

export function PersonalScreensRow() {
  const t = useT();
  const { push } = useNavigation();
  return (
    <SettingsSection title={t("mobile.settings.myScreens")}>
      <SettingsLinkRow
        icon={History}
        label={t("mobile.history.title")}
        onPress={() => {
          push({ name: "history" });
        }}
      />
      <SettingsLinkRow
        icon={GraduationCap}
        label={t("trainings.mobile.title")}
        onPress={() => {
          push({ name: "training" });
        }}
      />
    </SettingsSection>
  );
}
