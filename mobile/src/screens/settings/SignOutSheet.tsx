import { LogOut, X } from "lucide-react-native";
import { Modal, View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useStyles } from "../../theme/ThemeProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { createSheetStyles } from "../../features/ovitrap-lifecycle/sheet-styles.ts";

interface Props {
  readonly isOpen: boolean;
  readonly isBusy: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** "Are you sure?" before ending the session: what happens, red confirm, cancel. */
export function SignOutSheet({ isOpen, isBusy, onConfirm, onCancel }: Props) {
  const t = useT();
  const styles = useStyles(createSheetStyles);
  return (
    <Modal transparent visible={isOpen} onRequestClose={onCancel}>
      <View style={styles.root}>
        <View style={styles.scrim} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <AppText variant="h1" accessibilityRole="header">
            {t("mobile.settings.signOutTitle")}
          </AppText>
          <AppText>{t("mobile.settings.signOutBody")}</AppText>
          <PrimaryButton
            tone="danger"
            icon={LogOut}
            label={t("mobile.settings.signOutConfirm")}
            isLoading={isBusy}
            onPress={onConfirm}
          />
          <SecondaryButton
            icon={X}
            label={t("common.actions.cancel")}
            disabled={isBusy}
            onPress={onCancel}
          />
        </View>
      </View>
    </Modal>
  );
}
