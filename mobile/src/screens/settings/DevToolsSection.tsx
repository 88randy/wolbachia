import { View } from "react-native";

import { useServices } from "../../app/services-context.ts";
import { useOutboxAction } from "../../outbox/use-outbox-action.ts";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { Notice } from "../../ui/Notice.tsx";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { SettingsSection } from "./SettingsSection.tsx";
import { buildTestEvent } from "./test-event.ts";

/**
 * Tools to inspect this phone's id and save a test record using the authenticated session. Shown only when the build sets `EXPO_PUBLIC_DEV_TOOLS=1`.
 */
export function DevToolsSection() {
  const t = useT();
  const { deviceId, engine } = useServices();
  const { push } = useNavigation();
  const { run, errorKey } = useOutboxAction(() => engine.enqueue(buildTestEvent(new Date())));
  return (
    <SettingsSection title={t("mobile.dev.title")}>
      <View className="gap-1 rounded-2xl bg-surface-muted p-3">
        <AppText variant="caption" tone="secondary">
          {t("mobile.dev.deviceId")}
        </AppText>
        {/* Caption size and tabular figures: the id wraps at its hyphens, never leaving one lone character. */}
        <AppText variant="caption" selectable isMonospace>
          {deviceId}
        </AppText>
      </View>
      {errorKey !== null && <Notice tone="critical" icon="alert" message={t(errorKey)} />}
      <SecondaryButton label={t("mobile.dev.addEvent")} onPress={run} />
      <SecondaryButton
        label={t("mobile.preview.title")}
        onPress={() => {
          push({ name: "stylePreview" });
        }}
      />
    </SettingsSection>
  );
}
