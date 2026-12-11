import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Fact } from "../../components/kit/FactList";
import { useLanguage } from "../../i18n/use-language";
import { EntityName } from "../../lookups/EntityName";
import { BagCodeLink } from "../../lab/trace/BagCodeLink";
import { formatInventoryQuantity } from "../format-inventory-quantity";
import type { WriteOffForm } from "./use-write-off-form";
import type { WriteOffTarget } from "./write-off-draft";

function lotItems(
  target: Extract<WriteOffTarget, { kind: "lot" }>,
  form: WriteOffForm,
  format: { t: TFunction; locale: "es-MX" | "en" },
): Fact[] {
  const { t, locale } = format;
  const { lot } = target;
  const place = form.locations.find((location) => location.id === target.locationId);
  const unit = lot.supply_version.unit === "piece" ? "" : ` ${lot.supply_version.unit}`;
  return [
    {
      id: "supply",
      label: t("allocation.writeOff.summary.supply"),
      value: lot.supply_version.label,
    },
    { id: "lot", label: t("allocation.writeOff.kindLot"), value: lot.code },
    {
      id: "center",
      label: t("allocation.writeOff.summary.center"),
      value: <EntityName kind="center" id={lot.center} />,
    },
    { id: "location", label: t("allocation.writeOff.summary.location"), value: place?.name ?? "—" },
    {
      id: "quantity",
      label: t("allocation.writeOff.summary.lotQuantity"),
      value:
        lot.quantity === null ? "—" : `${formatInventoryQuantity(lot.quantity, locale)}${unit}`,
    },
  ];
}

/** What the scanned code found, so the person only checks it, picks the reason and confirms. */
export function WriteOffTargetSummary({ form }: { form: WriteOffForm }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { target } = form;
  if (!target) return null;
  const items: Fact[] =
    target.kind === "lot"
      ? lotItems(target, form, { t, locale: language })
      : [
          {
            id: "bag",
            label: t("allocation.writeOff.kindBag"),
            value: <BagCodeLink code={target.bag.code} />,
          },
          {
            id: "quantity",
            label: t("allocation.writeOff.summary.lotQuantity"),
            value: t("allocation.writeOff.summary.wholeBag"),
          },
        ];
  return (
    <div className="rounded-xl border border-line bg-surface-muted p-4">
      <FactList facts={items} />
    </div>
  );
}
