import { Modal, Pressable, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Button } from "../ui/Button.tsx";
import { MapFilterChoices } from "./MapFilterChoices.tsx";
import { createMapFilterSheetStyles } from "./map-chrome-styles.ts";
import type { MapStatusFilter } from "./map-status-filter.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly isOpen: boolean;
  readonly points: readonly MapPoint[];
  readonly filter: MapStatusFilter;
  readonly onFilter: (filter: MapStatusFilter) => void;
  readonly onClose: () => void;
}

/** Status filters with their counts; choosing one applies it and closes the sheet. */
export function MapFilterSheet({ isOpen, onClose, ...choices }: Props) {
  const t = useT();
  const styles = useStyles(createMapFilterSheetStyles);
  return (
    <Modal transparent visible={isOpen} onRequestClose={onClose} animationType="fade">
      <View style={styles.root}>
        <Pressable
          style={styles.scrim}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.map.filterClose")}
          onPress={onClose}
        />
        <View style={styles.sheet} accessibilityViewIsModal>
          <AppText variant="h2" accessibilityRole="header">
            {t("mobile.map.filterTitle")}
          </AppText>
          <MapFilterChoices {...choices} onClose={onClose} />
          <Button variant="text" label={t("mobile.map.filterClose")} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
