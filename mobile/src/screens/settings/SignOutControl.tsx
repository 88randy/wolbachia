import { LogOut } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { SignOutSheet } from "./SignOutSheet.tsx";
import { useSignOut } from "./use-sign-out.ts";
import type { SignOutNotice } from "./use-sign-out.ts";

function SignOutMessage({ notice }: { readonly notice: SignOutNotice }) {
  const t = useT();
  if (notice === null) return null;
  const message =
    notice.kind === "pending"
      ? t("mobile.settings.signOutPending", { count: notice.count })
      : t("mobile.settings.signOutFailed");
  return <InfoNotice tone="warning" message={message} />;
}

/** Sign out, next to Lock: visible always; disabled with its reason while a shift is open. */
export function SignOutControl() {
  const t = useT();
  const model = useSignOut();
  const reason = model.isShiftOpen === true ? t("mobile.settings.signOutShiftOpen") : undefined;
  return (
    <>
      <SignOutMessage notice={model.notice} />
      <SecondaryButton
        tone="danger"
        icon={LogOut}
        label={t("mobile.settings.signOut")}
        disabled={model.isShiftOpen !== false}
        accessibilityHint={reason}
        onPress={model.request}
      />
      {reason ? (
        <AppText variant="caption" tone="secondary" className="text-center">
          {reason}
        </AppText>
      ) : null}
      <SignOutSheet
        isOpen={model.isConfirming}
        isBusy={model.isBusy}
        onConfirm={model.confirm}
        onCancel={model.cancel}
      />
    </>
  );
}
