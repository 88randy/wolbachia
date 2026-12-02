import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { InboxItem } from "../../components/kit/Inbox";
import type { Stage } from "../../components/kit/StatusStrip";
import { useFormatDateTime } from "../../format/use-format-date-time";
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
            count: holds,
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
            count: open,
            label: t("hub.invHome.openDiscrepancies", { count: open }),
            link: { to: "/inventory/discrepancies", search: { status: "open" } },
          }
        : undefined,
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
      // Returns to accept have no read model yet (#445): the badge says so instead of a number.
      badge: { tone: "neutral", count: "—", label: t("hub.invHome.returnsUnavailable") },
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
 * The four stages of the material, always in the same places. A stage this profile cannot read
 * keeps its slot with "—" and the reason, so the flow reads the same for every profile; no
 * figure, badge or detail of it is shown or fetched.
 */
export function useHomeStages(data: InventoryHomeData): Stage[] {
  const { t } = useTranslation();
  const can = useCan();
  const stages = [warehouseStage(data, t), transitStage(data, t), ...outboundStages(data, t)];
  return stages.map((stage) =>
    can(STAGE_PERMISSIONS[stage.id] ?? "")
      ? stage
      : { ...stage, badge: undefined, sub: undefined, unavailable: t("hub.invHome.noAccess") },
  );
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

/** The inbox rows: oldest first within each kind, no global urgency ranking (#445). */
export function useHomeInbox(data: InventoryHomeData): InboxItem[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const withDate = (item: InboxItem, at: string) => ({ ...item, meta: format(at) });
  return [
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
