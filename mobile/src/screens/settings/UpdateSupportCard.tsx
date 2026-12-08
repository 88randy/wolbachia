import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import type { SettingsState } from "./settings-service.ts";
import { SettingsSection } from "./SettingsSection.tsx";

export function UpdateSupportCard({ state }: { readonly state: SettingsState }) {
  const t = useT();
  return (
    <SettingsSection title={t("mobile.settings.support")}>
      <AppText variant="body" selectable>
        {state.support ?? t("mobile.settings.supportUnavailable")}
      </AppText>
      <AppText variant="caption" tone="secondary">
        {`${t("mobile.settings.version")}: ${state.runningVersion}`}
      </AppText>
    </SettingsSection>
  );
}
