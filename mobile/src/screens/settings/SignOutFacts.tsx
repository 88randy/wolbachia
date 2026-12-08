import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";

interface Props {
  /** Records still to send. */
  readonly unsent: number;
  readonly isOnline: boolean;
}

/** What the courier should know before confirming: how many records wait and what offline means. */
export function SignOutFacts({ unsent, isOnline }: Props) {
  const t = useT();
  const signalKey =
    unsent > 0 ? "mobile.settings.signOutOfflineUnsent" : "mobile.settings.signOutOffline";
  return (
    <>
      {unsent > 0 ? (
        <AppText>{t("mobile.settings.signOutUnsent", { count: unsent })}</AppText>
      ) : null}
      {isOnline ? null : <AppText tone="secondary">{t(signalKey)}</AppText>}
    </>
  );
}
