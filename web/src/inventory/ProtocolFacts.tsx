import type { Schemas } from "@wolbachia/api-client";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../i18n/use-language";
import { formatInventoryQuantity } from "./format-inventory-quantity";
import { protocolValuesOf } from "./inventory-protocol";
import { fieldKeys } from "./inventory-fields";
import { minuteText } from "./inventory-form-values";
import styles from "./inventory.module.css";
type Protocol = Schemas["Protocol"];
const scalarFields = [
  "name",
  "shelf_life_seconds",
  "expiry_basis",
  "temperature_min",
  "temperature_max",
  "humidity_min",
  "humidity_max",
] as const;
function ProtocolArrays({ protocol }: { protocol: Protocol }) {
  const { t } = useTranslation();
  const parsed = protocolValuesOf(protocol);
  if (!parsed)
    return (
      <div>
        <dt>{t("inventory.section.options")}</dt>
        <dd>{t("inventory.state.unavailable")}</dd>
      </div>
    );
  const windows = parsed.reading_windows
    .map(([start, end]) => minuteText(start) + "–" + minuteText(end))
    .join(", ");
  const required = parsed.required_fields
    .map((key) => t(fieldKeys[key] ?? "inventory.field.name"))
    .join(", ");
  return (
    <>
      <div>
        <dt>{t("inventory.section.options")}</dt>
        <dd>{windows || t("inventory.state.unconfigured")}</dd>
      </div>
      <div>
        <dt>{t("inventory.section.biology")}</dt>
        <dd>{required || t("inventory.state.unconfigured")}</dd>
      </div>
    </>
  );
}
export function ProtocolFacts({ protocol }: { protocol: Protocol | null }) {
  const { t } = useTranslation();
  if (!protocol) return <p>{t("inventory.state.unconfigured")}</p>;
  return (
    <dl className={styles.summary}>
      {scalarFields.map((field) => (
        <ScalarProtocolFact key={field} field={field} protocol={protocol} />
      ))}
      <div>
        <dt>{t("inventory.field.incidentType")}</dt>
        <dd>{protocol.incident_type?.label ?? t("inventory.state.unconfigured")}</dd>
      </div>
      <ProtocolArrays protocol={protocol} />
    </dl>
  );
}
type ScalarField = (typeof scalarFields)[number];

function scalarValue(
  field: ScalarField,
  protocol: Protocol,
  format: { t: TFunction; language: ReturnType<typeof useLanguage>["language"] },
) {
  const { t, language } = format;
  const raw = String(protocol[field] ?? "");
  if (field === "expiry_basis" && protocol.expiry_basis === "laid_on")
    return t("inventory.field.laidOn");
  if (field === "shelf_life_seconds" && raw)
    return t("inventory.unit.days", { count: Math.round(Number(raw) / 86400) });
  if (field !== "name" && field !== "expiry_basis" && raw)
    return formatInventoryQuantity(raw, language);
  return raw || t("inventory.state.unconfigured");
}
function ScalarProtocolFact({ field, protocol }: { field: ScalarField; protocol: Protocol }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const value = scalarValue(field, protocol, { t, language });
  return (
    <div>
      <dt>{t(fieldKeys[field === "name" ? "protocol_name" : field] ?? "inventory.field.name")}</dt>
      <dd>{value}</dd>
    </div>
  );
}
