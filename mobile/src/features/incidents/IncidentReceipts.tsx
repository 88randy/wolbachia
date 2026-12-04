import { View } from "react-native";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { formatInboxTime } from "../../sync/format-time.ts";
import { useOrganizationTimeZone } from "../../sync/use-organization-time-zone.ts";
import { AppText } from "../../ui/AppText.tsx";

type Receipt = Schemas["IncidentDeliveryReceipt"];
const ROLES: Readonly<Record<Receipt["recipient_role"], MessageKey>> = {
  supervisor: "mobile.incidents.roleSupervisor",
  coordinator: "mobile.incidents.roleCoordinator",
  terminal: "mobile.incidents.roleTerminal",
  other: "mobile.incidents.roleOther",
};
const CHANNELS: Readonly<Record<Receipt["channel"], MessageKey>> = {
  in_app: "mobile.incidents.channelInApp",
  email: "mobile.incidents.channelEmail",
};
const OUTCOMES: Readonly<Record<Receipt["outcome"], MessageKey>> = {
  delivered: "mobile.incidents.outcomeDelivered",
  read: "mobile.incidents.outcomeRead",
  sent: "mobile.incidents.outcomeSent",
  failed: "mobile.incidents.outcomeFailed",
  skipped: "mobile.incidents.outcomeSkipped",
  failed_final: "mobile.incidents.outcomeFailedFinal",
};

/** Only real delivery records; office receipt or a queued notice is never shown as delivery. */
export function IncidentReceipts({ receipts }: { readonly receipts: readonly Receipt[] }) {
  const t = useT();
  const locale = useLocale();
  const timeZone = useOrganizationTimeZone();
  return (
    <View className="gap-1">
      <AppText variant="bodyStrong">{t("mobile.incidents.receipts")}</AppText>
      {receipts.length ? (
        receipts.map((receipt, index) => (
          <View key={`${receipt.channel}-${String(index)}`} className="flex-row flex-wrap gap-x-2">
            <AppText variant="caption">{t(ROLES[receipt.recipient_role])}</AppText>
            <AppText variant="caption" tone="secondary">
              {t(CHANNELS[receipt.channel])}
            </AppText>
            <AppText variant="caption">{t(OUTCOMES[receipt.outcome])}</AppText>
            <AppText variant="caption" tone="secondary">
              {formatInboxTime(receipt.at, { locale, timeZone })}
            </AppText>
          </View>
        ))
      ) : (
        <AppText variant="caption" tone="secondary">
          {t("mobile.incidents.noReceipts")}
        </AppText>
      )}
    </View>
  );
}
