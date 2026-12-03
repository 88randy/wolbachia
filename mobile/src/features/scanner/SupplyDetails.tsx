import { Package } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { kitShadow } from "../../ui/kit-styles.ts";
import type { ScannerResource } from "./resource-source.ts";

type Supply = NonNullable<ScannerResource["supply"]>;

/** A recorded date, or an explicitly non-expiring supply. Unknown expiry is a separate warning. */
function ExpiryLine({ supply }: { readonly supply: Supply }) {
  const t = useT();
  if (supply.expiryState === "known" && supply.expiryDate)
    return <AppText>{t("field.scan.supplyExpiry", { date: supply.expiryDate })}</AppText>;
  if (supply.expiryState === "not_applicable")
    return <AppText>{t("field.scan.supplyNoExpiry")}</AppText>;
  return null;
}

function SupplyCard({ code, supply }: { readonly code: string | null; readonly supply: Supply }) {
  const t = useT();
  return (
    <View className="gap-3 rounded-card border border-line bg-surface p-4" style={kitShadow.card}>
      <View className="flex-row items-center gap-2">
        <Package size={24} />
        <AppText variant="h2" accessibilityRole="header">
          {supply.supplyName ?? t("field.scan.supplyTitle")}
        </AppText>
      </View>
      {code ? <AppText variant="bodyStrong">{t("field.scan.supplyLot", { code })}</AppText> : null}
      {supply.unitLabel ? (
        <AppText>{t("field.scan.supplyUnit", { unit: supply.unitLabel })}</AppText>
      ) : null}
      <AppText variant="bodyStrong">
        {t("field.scan.supplyQuantity", { quantity: supply.expected })}
      </AppText>
      <AppText tone="secondary">{t("field.scan.supplyDate", { date: supply.date })}</AppText>
      <ExpiryLine supply={supply} />
    </View>
  );
}

/**
 * What the scanned supply is: lot code, supply/unit labels, expiry with its source, the planned
 * quantity and day. Nothing missing is filled in: an unrecorded expiry is never "does not expire".
 */
export function SupplyDetails({ resource }: { readonly resource: ScannerResource }) {
  const t = useT();
  const supply = resource.supply;
  if (!supply) return <InfoNotice tone="warning" message={t("field.scan.unavailable")} />;
  const isMissing = !resource.code || !supply.supplyName || !supply.unitLabel;
  return (
    <View className="gap-3">
      <SupplyCard code={resource.code} supply={supply} />
      {supply.expiryState === "unknown" ? (
        <InfoNotice tone="warning" message={t("field.scan.supplyExpiryUnknown")} />
      ) : null}
      {isMissing ? <InfoNotice tone="warning" message={t("field.scan.supplyMissing")} /> : null}
    </View>
  );
}
