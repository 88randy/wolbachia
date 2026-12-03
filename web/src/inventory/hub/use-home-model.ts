import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { InboxItem } from "../../components/kit/Inbox";
import type { Stage } from "../../components/kit/StatusStrip";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { useCan } from "../../session/use-can";
import type { InventoryHomeData } from "./use-inventory-home";

type Translate = (key: MessageKey, options?: Record<string, unknown>) => string;

function warehouseStage(data: InventoryHomeData, t: Translate): Stage {
  const holds = data.conditionHolds ?? 0;
  return {
    id: "warehouse",
    label: t("hub.invHome.warehouse"),
    value: data.available,
    unit: t("hub.invHome.unitLots"),
    link: { to: "/inventory/lots", search: { status: "available" } },
    sub: t("hub.invHome.warehouseSub", { count: data.drafts ?? 0 }),
    badge:
      holds > 0
        ? {
            tone: "critical",
            count: `${String(holds)} ${t("hub.invHome.badgeHolds")}`,
            label: t("hub.invHome.conditionHolds", { count: holds }),
            link: { to: "/inventory/lots", search: { blocked_by: "condition_breach" } },
          }
        : undefined,
  };
}

function transitStage(data: InventoryHomeData, t: Translate): Stage {
  const open = data.discrepancies.data?.count ?? 0;
  return {
    id: "transit",
    label: t("hub.invHome.transit"),
    value: data.toReceive.data?.count,
    unit: t("hub.invHome.unitTransfers"),
    link: { to: "/inventory/transfers", search: { state: "dispatched" } },
    sub: t("hub.invHome.transitSub", { count: data.toDispatch.data?.count ?? 0 }),
    badge:
      open > 0
        ? {
            tone: "warning",
            count: `${String(open)} ${t("hub.invHome.badgeDiscrepancies")}`,
            label: t("hub.invHome.openDiscrepancies", { count: open }),
            link: { to: "/inventory/discrepancies", search: { status: "open" } },
          }
        : undefined,
  };
}

/** Returns to accept: a badge on "with couriers", linked to the W16 list of those returns. */
function returnsBadge(data: InventoryHomeData, t: Translate): Stage["badge"] {
  const count = data.returns.data?.count ?? 0;
  if (count === 0) return undefined;
  return {
    tone: "warning",
    count: `${String(count)} ${t("hub.invHome.badgeReturns")}`,
    label: t("hub.invHome.returnsToAccept", { count }),
    link: { to: "/inventory/reconciliations", search: { pending_returns: "true" } },
  };
}

function outboundStages(data: InventoryHomeData, t: Translate): Stage[] {
  return [
    {
      id: "couriers",
      label: t("hub.invHome.couriers"),
      value: data.released,
      unit: t("hub.invHome.unitDeliveries"),
      link: { to: "/inventory/assignments" },
      sub: t("hub.invHome.couriersSub", { count: data.planned ?? 0 }),
      badge: returnsBadge(data, t),
    },
    {
      id: "used",
      label: t("hub.invHome.used"),
      value: data.writeOffs,
      unit: t("hub.invHome.unitWriteOffs"),
      link: { to: "/inventory/write-offs" },
      sub: t("hub.invHome.usedSub"),
    },
  ];
}

const STAGE_PERMISSIONS: Readonly<Record<string, string>> = {
  warehouse: "lot.read",
  transit: "transfer.read",
  couriers: "inventory.allocate",
  used: "inventory.write_off",
};

/**
 * The stages of the material this profile may read (CLAUDE.md: no permission, hidden). A readable
 * stage whose source does not exist yet shows "—" with the reason instead of a number.
 */
export function useHomeStages(data: InventoryHomeData): Stage[] {
  const { t } = useTranslation();
  const can = useCan();
  const stages = [warehouseStage(data, t), transitStage(data, t), ...outboundStages(data, t)];
  return stages.filter((stage) => can(STAGE_PERMISSIONS[stage.id] ?? ""));
}

type Transfer = Schemas["Transfer"];

function transferItem(transfer: Transfer, kind: "receive" | "dispatch", t: Translate): InboxItem {
  return {
    id: `${kind}-${transfer.id}`,
    kind,
    tone: kind === "receive" ? "info" : "neutral",
    code: transfer.code,
    title: t(kind === "receive" ? "hub.invHome.toReceive" : "hub.invHome.toDispatch"),
    action: {
      label: t(kind === "receive" ? "hub.invHome.kindReceive" : "hub.invHome.kindDispatch"),
      link: { to: "/inventory/transfers/$code", params: { code: transfer.code } },
    },
  };
}

type Reconciliation = Schemas["SupplyReconciliationRead"];

/**
 * A courier's day with returns to accept. Reconciliations have no human code: the row shows the
 * delivery day and opens the W16 quick view of that reconciliation (`?peek=<id>`).
 */
function returnItem(
  row: Reconciliation,
  t: Translate,
  format: { day: (iso: string) => string; when: (iso: string) => string },
): InboxItem {
  const declared = row.pending_returns[0]?.declared_at;
  return {
    id: `accept-${row.id}`,
    kind: "accept",
    tone: "warning",
    code: format.day(row.assignment.date),
    title: t("hub.invHome.returnsToAccept", { count: row.pending_returns.length }),
    meta: declared && format.when(declared),
    action: {
      label: t("hub.invHome.kindAccept"),
      link: {
        to: "/inventory/reconciliations",
        search: { pending_returns: "true", date: row.assignment.date, peek: row.id },
      },
    },
  };
}

/** The inbox rows: oldest first within each kind, no global urgency ranking (issue 445). */
export function useHomeInbox(data: InventoryHomeData): InboxItem[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const day = useFormatCalendarDate();
  const withDate = (item: InboxItem, at: string) => ({ ...item, meta: format(at) });
  return [
    ...(data.returns.data?.results ?? []).map((row) => returnItem(row, t, { day, when: format })),
    ...(data.toReceive.data?.results ?? []).map((row) =>
      withDate(transferItem(row, "receive", t), row.created_at),
    ),
    ...(data.toDispatch.data?.results ?? []).map((row) =>
      withDate(transferItem(row, "dispatch", t), row.created_at),
    ),
    ...(data.discrepancies.data?.results ?? []).map((row): InboxItem => ({
      id: `resolve-${row.id}`,
      kind: "resolve",
      tone: "warning",
      code: row.code,
      title: t("hub.invHome.discrepancy"),
      meta: format(row.created_at),
      action: {
        label: t("hub.invHome.kindResolve"),
        link: { to: "/inventory/discrepancies/$code", params: { code: row.code } },
      },
    })),
  ];
}
