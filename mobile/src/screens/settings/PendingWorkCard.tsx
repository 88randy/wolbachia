import { FileText, Inbox } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import type { SettingsState } from "./settings-service.ts";
import { SettingsSection } from "./SettingsSection.tsx";

/** Label on the left, count on the right in tabular figures; long labels wrap at word boundaries. */
function WorkCountRow({
  label,
  value,
  isFirst = false,
}: {
  readonly label: string;
  readonly value: number;
  readonly isFirst?: boolean;
}) {
  return (
    <View
      className={`flex-row items-start justify-between gap-3 px-4 py-3 ${isFirst ? "" : "border-t border-line"}`}
    >
      <AppText className="flex-1">{label}</AppText>
      <AppText variant="number" isMonospace>
        {value}
      </AppText>
    </View>
  );
}

function WorkCountList({ state }: { readonly state: SettingsState }) {
  const t = useT();
  return (
    <View className="overflow-hidden rounded-2xl border border-line">
      <WorkCountRow isFirst label={t("mobile.settings.events")} value={state.pendingEvents} />
      <WorkCountRow label={t("mobile.settings.files")} value={state.pendingFiles} />
      <WorkCountRow label={t("mobile.settings.drafts")} value={state.drafts} />
    </View>
  );
}

export function PendingWorkCard({
  state,
  onInbox,
  onDrafts,
}: {
  readonly state: SettingsState;
  readonly onInbox: () => void;
  readonly onDrafts: () => void;
}) {
  const t = useT();
  return (
    <SettingsSection title={t("mobile.settings.pendingWork")}>
      <WorkCountList state={state} />
      <SecondaryButton icon={Inbox} label={t("mobile.settings.viewUploads")} onPress={onInbox} />
      {state.drafts > 0 ? (
        <SecondaryButton
          icon={FileText}
          label={t("mobile.settings.viewDrafts")}
          onPress={onDrafts}
        />
      ) : null}
    </SettingsSection>
  );
}
