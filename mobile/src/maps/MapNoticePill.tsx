import { useState } from "react";
import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapNoticeCard } from "./MapNoticeCard.tsx";
import { MapNoticeSummary } from "./MapNoticeSummary.tsx";
import { createMapNoticeStyles } from "./map-chrome-styles.ts";
import type { MapChromeNotices } from "./map-chrome-types.ts";

/**
 * Notices never reserve space over the map: a small pill counts them, a tap shows the full text,
 * and "dismiss" hides them until the set of notices changes.
 */
export function MapNoticePill({ count, signature, tone, children }: MapChromeNotices) {
  const styles = useStyles(createMapNoticeStyles);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [isExpanded, setExpanded] = useState(false);
  if (count === 0 || dismissed === signature) return null;
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      {isExpanded ? (
        <MapNoticeCard
          onCollapse={() => {
            setExpanded(false);
          }}
        >
          {children}
        </MapNoticeCard>
      ) : (
        <MapNoticeSummary
          count={count}
          tone={tone}
          onExpand={() => {
            setExpanded(true);
          }}
          onDismiss={() => {
            setDismissed(signature);
          }}
        />
      )}
    </View>
  );
}
