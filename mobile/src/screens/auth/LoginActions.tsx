import { LogIn } from "lucide-react-native";

import { loginButtonState } from "../../auth/login-button.ts";
import type { useLoginForm } from "../../auth/use-login-form.ts";
import { useT } from "../../i18n/I18nProvider.tsx";
import { BottomActions } from "../../ui/BottomActions.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { FinalUploadCard } from "./FinalUploadCard.tsx";
import { ParkedRecordsNotice } from "./ParkedRecordsNotice.tsx";

interface Props {
  readonly form: ReturnType<typeof useLoginForm>;
  readonly isOnline: boolean;
}

/** The login button, always with its reason, and above it the live final-upload card when it waits. */
export function LoginActions({ form, isOnline }: Props) {
  const t = useT();
  const button = loginButtonState({
    isOnline,
    isBusy: form.isBusy,
    isCleanupRetry: form.isCleanupRetry,
    isFinalUploadPending: form.isFinalUploadPending,
    hasCredentials: form.username.trim() !== "" && form.password !== "",
  });
  return (
    <BottomActions>
      {form.isFinalUploadPending && !form.isCleanupRetry ? (
        <FinalUploadCard />
      ) : (
        <ParkedRecordsNotice />
      )}
      <PrimaryButton
        icon={LogIn}
        label={t(button.labelKey)}
        disabledReason={button.hintKey === null ? undefined : t(button.hintKey)}
        isLoading={button.isLoading}
        disabled={button.disabled}
        onPress={form.isCleanupRetry ? form.retryCleanup : form.submit}
      />
    </BottomActions>
  );
}
