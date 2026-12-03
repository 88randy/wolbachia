import type { LinkProps } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { Fact } from "../../../components/kit/FactList";
import { NumberCell } from "../../../components/kit/NumberCell";
import { useFormatDateTime } from "../../../format/use-format-date-time";
import { EmptyValue } from "../../../ui/EmptyValue";
import type { CenterRow } from "./centers-api";

type CountField = "quadrant_count" | "motorcycle_count" | "warehouse_count";

const COUNTS: readonly { labelKey: MessageKey; field: CountField; to: LinkProps["to"] }[] = [
  { labelKey: "centersAdmin.col.quadrants", field: "quadrant_count", to: "/operations/quadrants" },
  { labelKey: "centersAdmin.col.motorcycles", field: "motorcycle_count", to: "/fleet/motorcycles" },
  { labelKey: "centersAdmin.col.warehouses", field: "warehouse_count", to: "/inventory/locations" },
];

/** What the center holds; each count opens the list filtered by this center. */
export function useCenterCounts(center: CenterRow): Fact[] {
  const { t } = useTranslation();
  return COUNTS.map((count) => ({
    id: count.field,
    label: t(count.labelKey),
    value: (
      <NumberCell
        value={center[count.field] ?? 0}
        link={{ to: count.to, search: { center: center.id } }}
        filter={`${t(count.labelKey)} · ${center.code}`}
      />
    ),
  }));
}

/** When, who and why, for an inactive center; nothing for an active one. */
function useDeactivationFacts(center: CenterRow): Fact[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  if (!center.deactivated_at) return [];
  return [
    {
      id: "deactivated_at",
      label: t("centersAdmin.detail.deactivatedAt"),
      value: formatDateTime(center.deactivated_at),
    },
    {
      id: "deactivated_by",
      label: t("centersAdmin.detail.deactivatedBy"),
      value: center.deactivated_by_name ?? <EmptyValue />,
    },
    {
      id: "deactivated_reason",
      label: t("centersAdmin.detail.deactivatedReason"),
      value: center.deactivated_reason,
    },
  ];
}

/** Name, dates and, for an inactive center, who closed it and why. */
export function useCenterFacts(center: CenterRow): Fact[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  return [
    { id: "name", label: t("centersAdmin.form.name"), value: center.name },
    {
      id: "created",
      label: t("centersAdmin.detail.created"),
      value: formatDateTime(center.created_at),
    },
    {
      id: "updated",
      label: t("centersAdmin.col.updated"),
      value: formatDateTime(center.updated_at),
    },
    ...useDeactivationFacts(center),
  ];
}
