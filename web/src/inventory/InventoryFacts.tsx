import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { FactList } from "../components/kit/FactList";
import type { Fact } from "../components/kit/FactList";
import type { InventoryRecord } from "./inventory-links";
import { inventoryValuesOf } from "./inventory-form-values";
import { fieldKeys } from "./inventory-fields";
import { ProtocolFacts } from "./ProtocolFacts";
import { useInventoryContext } from "./use-inventory-context";

const enumKeys: Record<string, MessageKey> = {
  warehouse: "inventory.option.warehouse",
  biofactory: "inventory.option.biofactory",
  center: "inventory.option.center",
  piece: "inventory.option.piece",
  lot: "inventory.option.lot",
  laid_on: "inventory.field.laidOn",
};
const ENUM_FIELDS = new Set(["kind", "identity_kind", "expiry_basis"]);
const identities = new Set([
  "code",
  "supply_id",
  "center_id",
  "quadrant_id",
  "owner_id",
  "initial_location_id",
  "incident_type_id",
]);
type Translate = (key: MessageKey) => string;

function scalarText(name: string, value: string, t: Translate) {
  if (value === "true" || value === "false")
    return t(value === "true" ? "inventory.option.yes" : "inventory.option.no");
  const option = ENUM_FIELDS.has(name) ? enumKeys[value] : undefined;
  if (option) return t(option);
  return value || t("inventory.state.unconfigured");
}

function recordFacts(record: InventoryRecord, t: Translate): Fact[] {
  const facts: Fact[] = Object.entries(inventoryValuesOf(record))
    .filter(([key]) => fieldKeys[key] && !identities.has(key))
    .map(([name, value]) => ({
      id: name,
      label: t(fieldKeys[name] ?? "inventory.field.name"),
      value: scalarText(name, value, t),
    }));
  if ("owner_label" in record)
    facts.push({ id: "owner", label: t("inventory.field.owner"), value: record.owner_label });
  if ("location_version" in record && record.location_version)
    facts.push({
      id: "location",
      label: record.location_version.code,
      value: record.location_version.name,
    });
  return facts;
}

/** Read access exposes returned facts even when configuration controls are unavailable. */
export function InventoryFacts({ record }: { record: InventoryRecord }) {
  const { t } = useTranslation();
  const custody =
    useInventoryContext().readContext.mode === "custody" && "supply_version" in record;
  return (
    <div className="flex flex-col gap-4">
      {custody && (
        <p className="m-0 text-label text-ink-2">{t("inventory.context.admissionPins")}</p>
      )}
      <FactList facts={recordFacts(record, t)} />
      {"protocol" in record && <ProtocolFacts protocol={record.protocol} />}
    </div>
  );
}
