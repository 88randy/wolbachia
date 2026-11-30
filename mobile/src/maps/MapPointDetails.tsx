import { useMemo } from "react";
import { View } from "react-native";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { useOrganizationTimeZone } from "../sync/use-organization-time-zone.ts";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Badge } from "../ui/Badge.tsx";
import { calendarFormat } from "../features/calendar/calendar-format.ts";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

function usePointFormat(time: string | null) {
  const locale = useLocale();
  const timeZone = useOrganizationTimeZone();
  return useMemo(() => {
    const format = calendarFormat(locale, timeZone);
    return { format, capturedAt: format.time(time), locale };
  }, [locale, timeZone, time]);
}

/** Missing phone history stays explicit rather than manufacturing a capture result. */
export function MapPointDetails({ point }: { readonly point: MapPoint }) {
  const t = useT();
  const { format, capturedAt, locale } = usePointFormat(point.lastCaptureTime ?? null);
  const styles = useStyles(createMapCardStyles);
  const labels = [
    point.dueDate
      ? t("mobile.map.dueDate", { value: format.dayDate(point.dueDate) })
      : t("mobile.map.dueDateUnknown"),
    point.ovitrapCode
      ? t("mobile.map.ovitrap", { code: point.ovitrapCode })
      : t("mobile.map.noOvitrap"),
    capturedAt ? t("mobile.map.lastCapture", { value: capturedAt }) : t("mobile.map.noCapture"),
    capturedAt ? (point.lastCaptureResult ?? t("mobile.map.captureResultUnknown")) : null,
    point.distanceM != null
      ? t("mobile.map.distance", { value: Math.round(point.distanceM).toLocaleString(locale) })
      : null,
  ];
  return (
    <View style={styles.details}>
      {point.timingLabel ? <Badge tone="warning" icon="clock" label={point.timingLabel} /> : null}
      {labels.map((label, index) =>
        label === null ? null : (
          <AppText key={index} variant="caption" isMonospace>
            {label}
          </AppText>
        ),
      )}
    </View>
  );
}
