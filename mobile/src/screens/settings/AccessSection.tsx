import { Lock } from "lucide-react-native";
import type { ReactNode } from "react";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { SettingsSection } from "./SettingsSection.tsx";

/**
 * Lock (keeps everything, secondary) and sign-out (destructive, passed as children), each with a
 * short explanation under it instead of one long banner.
 */
export function AccessSection({
  onLock,
  children,
}: {
  readonly onLock: () => void;
  readonly children: ReactNode;
}) {
  const t = useT();
  return (
    <SettingsSection title={t("mobile.settings.access")}>
      <SecondaryButton icon={Lock} label={t("mobile.settings.lockAccess")} onPress={onLock} />
      <AppText variant="caption" tone="secondary" className="px-1">
        {t("mobile.settings.lockHint")}
      </AppText>
      {children}
    </SettingsSection>
  );
}
