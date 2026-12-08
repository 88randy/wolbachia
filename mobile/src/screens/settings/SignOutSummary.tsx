import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SignOutFacts } from "./SignOutFacts.tsx";

/** Title, what sign-out does, and the facts the courier must read before confirming. */
export function SignOutSummary(props: { readonly unsent: number; readonly isOnline: boolean }) {
  const t = useT();
  return (
    <>
      <AppText variant="h1" accessibilityRole="header">
        {t("mobile.settings.signOutTitle")}
      </AppText>
      <AppText>{t("mobile.settings.signOutBody")}</AppText>
      <SignOutFacts {...props} />
    </>
  );
}
