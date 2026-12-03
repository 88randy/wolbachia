import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { InboxItem } from "../components/kit/Inbox";
import type { Stage } from "../components/kit/StatusStrip";
import { useFormatNumber } from "../format/use-formatters";
import { useCan } from "../session/use-can";
import type { CycleFacts, CycleStep } from "./cycle-status";
import { useCycleStatus } from "./use-cycle-status";

type Status = ReturnType<typeof useCycleStatus>;
type Translate = (key: MessageKey, options?: Record<string, unknown>) => string;
type Figure = (facts: CycleFacts) => number;

export const STEP_TITLES: Readonly<Record<CycleStep["id"], MessageKey>> = {
  risk: "scheduling.step.risk.title",
  assign: "scheduling.step.assign.title",
  review: "scheduling.step.review.title",
  reassign: "scheduling.step.reassign.title",
  intervention: "scheduling.step.intervention.title",
};

interface WeekStage {
  id: string;
  permission: string;
  labelKey: MessageKey;
  unitKey: MessageKey;
  to:
    | "/quadrants/risk"
    | "/quadrants/assignments"
    | "/quadrants/schedule"
    | "/scheduling/interventions";
  value: Figure;
  sub?: { labelKey: MessageKey; value: Figure };
  /** The step that needs attention, as a warning badge on its stage. */
  badge?: { labelKey: MessageKey; shortKey: MessageKey; value: Figure };
}

/** The cycle of the epi week, in order: risk, quadrants, schedule (late points), interventions. */
const WEEK_STAGES: readonly WeekStage[] = [
  {
    id: "risk",
    permission: "schedule.read",
    labelKey: "hub.schedHome.risk",
    unitKey: "hub.schedHome.unitBlocks",
    to: "/quadrants/risk",
    value: (facts) => facts.riskCount,
  },
  {
    id: "assign",
    permission: "schedule.read",
    labelKey: "hub.schedHome.assign",
    unitKey: "hub.schedHome.unitQuadrants",
    to: "/quadrants/assignments",
    value: (facts) => facts.quadrantCount,
    badge: {
      labelKey: "hub.schedHome.unassigned",
      shortKey: "hub.schedHome.badgeUnassigned",
      value: (facts) => facts.unassignedCount,
    },
  },
  {
    id: "review",
    permission: "schedule.read",
    labelKey: "hub.schedHome.planned",
    unitKey: "hub.schedHome.unitPoints",
    to: "/quadrants/schedule",
    value: (facts) => facts.taskCount,
    sub: { labelKey: "hub.schedHome.toVisit", value: (facts) => facts.pendingCount },
    badge: {
      labelKey: "hub.schedHome.late",
      shortKey: "hub.schedHome.badgeLate",
      value: (facts) => facts.pastPendingCount,
    },
  },
  {
    id: "intervention",
    permission: "intervention.read",
    labelKey: "hub.schedHome.interventions",
    unitKey: "hub.schedHome.unitInterventions",
    to: "/scheduling/interventions",
    value: (facts) => facts.interventionCount,
  },
];

interface Tools {
  status: Status;
  t: Translate;
  formatNumber: (value: number) => string;
}

function badgeOf(def: WeekStage, { status, t, formatNumber }: Tools): Stage["badge"] {
  const count = def.badge?.value(status.facts) ?? 0;
  if (!def.badge || count === 0) return undefined;
  const label = `${t(def.badge.labelKey)}: ${formatNumber(count)}`;
  const text = `${formatNumber(count)} ${t(def.badge.shortKey)}`;
  return { tone: "warning", count: text, label, link: { to: def.to } };
}

function toStage(def: WeekStage, tools: Tools): Stage {
  const { status, t, formatNumber } = tools;
  const isLoaded = !status.isLoading;
  return {
    id: def.id,
    label: t(def.labelKey),
    unit: t(def.unitKey),
    link: { to: def.to },
    // `undefined` while the week is still being read: the stage shows its skeleton.
    value: isLoaded ? def.value(status.facts) : undefined,
    error: status.isError ? { label: t("kit.strip.retry"), onRetry: status.refetch } : undefined,
    sub:
      def.sub && isLoaded
        ? `${t(def.sub.labelKey)}: ${formatNumber(def.sub.value(status.facts))}`
        : undefined,
    badge: badgeOf(def, tools),
  };
}

/** The scheduling home (issue 450): this epi week's cycle as a strip, unassigned quadrants as inbox. */
export function useSchedulingHome() {
  const { t } = useTranslation();
  const can = useCan();
  const tools: Tools = { status: useCycleStatus(), t, formatNumber: useFormatNumber() };
  const items = tools.status.unassigned.map((row): InboxItem => ({
    id: row.quadrant,
    kind: "assign",
    tone: "warning",
    code: row.code,
    title: t("hub.schedHome.unassignedTitle"),
    action: {
      label: t("hub.schedHome.kindAssign"),
      link: { to: "/quadrants/assignments", search: { code: row.code } },
    },
  }));
  return {
    status: tools.status,
    stages: WEEK_STAGES.filter((def) => can(def.permission)).map((def) => toStage(def, tools)),
    items,
  };
}
