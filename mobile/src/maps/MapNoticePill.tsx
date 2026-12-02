import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapNoticeCard } from "./MapNoticeCard.tsx";
import { MapNoticeSummary } from "./MapNoticeSummary.tsx";
import { createMapNoticeStyles } from "./map-chrome-styles.ts";
import type { MapChromeNotices } from "./map-chrome-types.ts";
import { useNoticePill } from "./use-notice-pill.ts";

/**
 * Notices never reserve space over the map: a small pill counts them, a tap shows the full text,
 * and "dismiss" hides them until the set of notices changes.
 */
export function MapNoticePill({
  count,
  signature,
  tone,
  reveal,
  collapse = 0,
  children,
}: MapChromeNotices & { readonly collapse?: number }) {
  const styles = useStyles(createMapNoticeStyles);
  const pill = useNoticePill(reveal, collapse);
  if (count === 0 || pill.dismissed === signature) return null;
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      {pill.isExpanded ? (
        <MapNoticeCard onCollapse={pill.fold}>{children}</MapNoticeCard>
      ) : (
        <MapNoticeSummary
          count={count}
          tone={tone}
          onExpand={pill.unfold}
          onDismiss={() => {
            pill.dismiss(signature);
          }}
        />
      )}
    </View>
  );
}
