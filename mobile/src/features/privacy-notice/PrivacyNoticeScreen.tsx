import { ShieldCheck } from "lucide-react-native";
import { View } from "react-native";

import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { AppScrollView } from "../../ui/AppScrollView.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { PrivacyNoticePurposes } from "./PrivacyNoticePurposes.tsx";
import type { PrivacyNoticeRow } from "./projection-state.ts";
import { useGivenPurposes } from "./use-given-purposes.ts";

interface PrivacyNoticeScreenProps {
  readonly notice: PrivacyNoticeRow;
  readonly isBusy: boolean;
  readonly hasFailed: boolean;
  readonly onAcknowledge: (given: ReadonlySet<string>) => void;
}

function NoticeText({ notice, hasFailed }: { notice: PrivacyNoticeRow; hasFailed: boolean }) {
  const t = useT();
  return (
    <>
      <AppText>{t("mobile.privacyNotice.intro", { version: notice.version })}</AppText>
      {hasFailed ? <InfoNotice tone="danger" message={t("mobile.privacyNotice.failed")} /> : null}
      <AppScrollView
        accessibilityLabel={t("mobile.privacyNotice.title")}
        className="max-h-96 rounded-2xl border border-line bg-surface px-4 py-3"
        nestedScrollEnabled
      >
        <AppText>{notice.body}</AppText>
      </AppScrollView>
    </>
  );
}

/** Blocks the app until the current version is acknowledged; the text works offline. */
export function PrivacyNoticeScreen(props: PrivacyNoticeScreenProps) {
  const t = useT();
  const { given, toggle } = useGivenPurposes();
  return (
    <ScreenScaffold
      header={<AppHeader title={t("mobile.privacyNotice.title")} onBack={null} showSync={false} />}
      footer={
        <PrimaryButton
          label={t("mobile.privacyNotice.accept")}
          icon={ShieldCheck}
          isLoading={props.isBusy}
          onPress={() => {
            props.onAcknowledge(given);
          }}
        />
      }
    >
      <View className="gap-4 px-4 py-4">
        <NoticeText notice={props.notice} hasFailed={props.hasFailed} />
        <PrivacyNoticePurposes purposes={props.notice.purposes} given={given} onToggle={toggle} />
      </View>
    </ScreenScaffold>
  );
}
