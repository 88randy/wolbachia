import { Check, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { ChoiceButton } from "../../ui/ChoiceButton.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import type { PrivacyNoticeRow } from "./projection-state.ts";

interface PrivacyNoticeScreenProps {
  readonly notice: PrivacyNoticeRow;
  readonly isBusy: boolean;
  readonly hasFailed: boolean;
  readonly onAcknowledge: (given: ReadonlySet<string>) => void;
}

/**
 * Blocks the app until the current version is acknowledged. The text works offline; the optional
 * uses are separate choices that never keep the person from continuing.
 */
export function PrivacyNoticeScreen({
  notice,
  isBusy,
  hasFailed,
  onAcknowledge,
}: PrivacyNoticeScreenProps) {
  const t = useT();
  const [given, setGiven] = useState<ReadonlySet<string>>(new Set());
  const toggle = (code: string) => {
    setGiven((current) => {
      const next = new Set(current);
      if (!next.delete(code)) next.add(code);
      return next;
    });
  };
  return (
    <ScreenScaffold
      header={<AppHeader title={t("mobile.privacyNotice.title")} onBack={null} showSync={false} />}
      footer={
        <PrimaryButton
          label={t("mobile.privacyNotice.accept")}
          icon={ShieldCheck}
          isLoading={isBusy}
          onPress={() => {
            onAcknowledge(given);
          }}
        />
      }
    >
      <View className="gap-4 px-4 py-4">
        <AppText>{t("mobile.privacyNotice.intro", { version: notice.version })}</AppText>
        {hasFailed ? <InfoNotice tone="danger" message={t("mobile.privacyNotice.failed")} /> : null}
        <ScrollView
          accessibilityLabel={t("mobile.privacyNotice.title")}
          className="max-h-96 rounded-2xl border border-line bg-surface px-4 py-3"
          nestedScrollEnabled
        >
          <AppText>{notice.body}</AppText>
        </ScrollView>
        {notice.purposes.length > 0 ? (
          <View className="gap-3">
            <AppText variant="title">{t("mobile.privacyNotice.optionalTitle")}</AppText>
            <AppText tone="secondary">{t("mobile.privacyNotice.optionalHint")}</AppText>
            {notice.purposes.map((code) => (
              <ChoiceButton
                key={code}
                label={code}
                icon={Check}
                tone="neutral"
                isSelected={given.has(code)}
                onPress={() => {
                  toggle(code);
                }}
              />
            ))}
          </View>
        ) : null}
      </View>
    </ScreenScaffold>
  );
}
