import { LogOut } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { SignOutBlocked } from "./SignOutBlocked.tsx";
import { SignOutSheet } from "./SignOutSheet.tsx";
import { useSignOut } from "./use-sign-out.ts";
import type { SignOutNotice } from "./use-sign-out.ts";

function SignOutNoticeView({
  notice,
  onDrafts,
}: {
  readonly notice: SignOutNotice;
  readonly onDrafts: () => void;
}) {
  const t = useT();
  const { push } = useNavigation();
  if (notice === null) return null;
  if (notice.kind === "failed")
    return <InfoNotice tone="warning" message={t("mobile.settings.signOutFailed")} />;
  return (
    <SignOutBlocked
      pending={notice.pending}
      onInbox={() => {
        push({ name: "inbox" });
      }}
      onDrafts={onDrafts}
    />
  );
}

interface Props {
  /** Opens the list of unfinished drafts (owned by the screen, shared with the pending-work card). */
  readonly onDrafts: () => void;
  /** Changes whenever a draft was discarded: the block is counted again. */
  readonly draftsRevision: number;
}

/** Sign out, the destructive action of its section: disabled with its reason while a shift is open. */
export function SignOutControl({ onDrafts, draftsRevision }: Props) {
  const t = useT();
  const model = useSignOut(draftsRevision);
  const helper =
    model.isShiftOpen === true
      ? t("mobile.settings.signOutShiftOpen")
      : t("mobile.settings.signOutHint");
  return (
    <>
      <SignOutNoticeView notice={model.notice} onDrafts={onDrafts} />
      <SecondaryButton
        tone="danger"
        icon={LogOut}
        label={t("mobile.settings.signOut")}
        disabled={model.isShiftOpen !== false}
        accessibilityHint={helper}
        onPress={model.request}
      />
      <AppText variant="caption" tone="secondary" className="px-1">
        {helper}
      </AppText>
      <SignOutSheet
        isOpen={model.isConfirming}
        isBusy={model.isBusy}
        onConfirm={model.confirm}
        onCancel={model.cancel}
      />
    </>
  );
}
