import { View } from "react-native";
import type { Schemas } from "@wolbachia/api-client";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { formatInboxTime } from "../../sync/format-time.ts";
import { useOrganizationTimeZone } from "../../sync/use-organization-time-zone.ts";
import { AppText } from "../../ui/AppText.tsx";

/** An offline reply shows its original phone time; a web comment its server time. */
export function IncidentComment({ comment }: { readonly comment: Schemas["OwnIncidentComment"] }) {
  const t = useT();
  const locale = useLocale();
  const timeZone = useOrganizationTimeZone();
  return (
    <View className="gap-0.5 rounded-2xl bg-surface-muted p-3">
      <AppText variant="bodyStrong">
        {comment.author_is_me
          ? t("mobile.incidents.you")
          : (comment.author_display ?? t("incidents.workspace.unavailable"))}
      </AppText>
      <AppText variant="caption" tone="secondary">
        {formatInboxTime(comment.device_time ?? comment.created_at, { locale, timeZone })}
      </AppText>
      <AppText variant="body">{comment.text}</AppText>
    </View>
  );
}
