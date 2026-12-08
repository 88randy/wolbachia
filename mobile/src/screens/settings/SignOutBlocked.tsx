import { FileText, Inbox } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import type { PendingWork } from "../../features/unfinished-drafts/types.ts";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";

interface Props {
  readonly pending: PendingWork;
  readonly onInbox: () => void;
  readonly onDrafts: () => void;
}

/** Counts of one use the singular text (`translate` adds "One"); a kind with none is not listed. */
function PendingLines({ pending }: { readonly pending: PendingWork }) {
  const t = useT();
  return (
    <View className="gap-1 px-1">
      {pending.events > 0 ? (
        <AppText>{t("mobile.settings.signOutEvents", { count: pending.events })}</AppText>
      ) : null}
      {pending.files > 0 ? (
        <AppText>{t("mobile.settings.signOutFiles", { count: pending.files })}</AppText>
      ) : null}
      {pending.drafts > 0 ? (
        <AppText>{t("mobile.settings.signOutDrafts", { count: pending.drafts })}</AppText>
      ) : null}
    </View>
  );
}

function BlockedAction(props: {
  readonly hint: string;
  readonly icon: LucideIcon;
  readonly label: string;
  readonly onPress: () => void;
}) {
  return (
    <>
      <AppText variant="caption" tone="secondary" className="px-1">
        {props.hint}
      </AppText>
      <SecondaryButton icon={props.icon} label={props.label} onPress={props.onPress} />
    </>
  );
}

/**
 * Why the sign-out did not happen, by kind. Records and files are only sent (never discarded);
 * drafts can be continued or discarded.
 */
export function SignOutBlocked({ pending, onInbox, onDrafts }: Props) {
  const t = useT();
  return (
    <View className="gap-3">
      <InfoNotice tone="warning" message={t("mobile.settings.signOutBlocked")} />
      <PendingLines pending={pending} />
      {pending.events + pending.files > 0 ? (
        <BlockedAction
          hint={t("mobile.settings.signOutSendHint")}
          icon={Inbox}
          label={t("mobile.settings.viewUploads")}
          onPress={onInbox}
        />
      ) : null}
      {pending.drafts > 0 ? (
        <BlockedAction
          hint={t("mobile.settings.signOutDraftsHint")}
          icon={FileText}
          label={t("mobile.settings.viewDrafts")}
          onPress={onDrafts}
        />
      ) : null}
    </View>
  );
}
