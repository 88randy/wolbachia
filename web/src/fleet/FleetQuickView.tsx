import { useTranslation } from "react-i18next";
import type { Fact } from "../components/kit/FactList";
import { RowQuickView } from "../components/kit/RowQuickView";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useFormatDateTime } from "../format/use-format-date-time";
import { EntityName } from "../lookups/EntityName";
import type { Motorcycle } from "./fleet-query";
import { blockedReasonKey, motorcycleStatus } from "./motorcycle-status";
import { useFleetAuthor } from "./use-fleet-author";

function useMotorcycleFacts(): (row: Motorcycle) => Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const author = useFleetAuthor();
  return (row) => [
    { id: "plate", label: t("fleet.column.plate"), value: row.plate || t("fleet.summary.unknown") },
    {
      id: "center",
      label: t("geography.field.center"),
      value: <EntityName kind="center" id={row.center} />,
    },
    ...(row.is_blocked
      ? [{ id: "blocked", label: t("fleet.status.blocked"), value: t(blockedReasonKey(row)) }]
      : []),
    { id: "created", label: t("fleet.summary.createdAt"), value: format(row.created_at) },
    { id: "author", label: t("fleet.summary.createdBy"), value: author(row.created_by) },
  ];
}

/** The motorcycle in `?peek=<code>`: plate, center, why it is blocked and when it was added. */
export function FleetQuickView(props: { rows: readonly Motorcycle[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      {...props}
      kind={t("discovery.typeOne.motorcycle")}
      codeOf={(row) => row.code}
      facts={useMotorcycleFacts()}
      status={(row) => <StatusBadge domain="motorcycle" state={motorcycleStatus(row)} />}
      record={(code) => ({ to: "/fleet/motorcycles/$code", params: { code } })}
    />
  );
}
