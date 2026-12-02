import { useTranslation } from "react-i18next";
import { GuardedButton } from "../components/kit/GuardedButton";
import { RecordPage } from "../components/kit/RecordPage";
import { StatusBadge } from "../components/kit/StatusBadge";
import { OverflowMenu } from "../components/templates/OverflowMenu";
import { PrintLabelLink } from "../labels/PrintLabelLink";
import type { MotorcycleDetail } from "./fleet-query";
import type { FleetRecordScope } from "./use-fleet-scope";
import { FleetTabs } from "./FleetTabs";
import { FleetHistory } from "./FleetHistory";
import { MotorcycleUses } from "./MotorcycleUses";
import { canFleetAction } from "./use-fleet-scope";
import type { useFleetOperations } from "./use-fleet-operations";
import { FleetRecordOperations } from "./FleetRecordOperations";
import { MotorcycleIdentity, MotorcycleSummary } from "./MotorcycleSummary";
import { MotorcycleNotices } from "./MotorcycleRecordHeader";
import { MotorcycleActionDialogs } from "./MotorcycleActions";
import { motorcycleStatus } from "./motorcycle-status";
import { useFleetTabs } from "./use-fleet-tabs";
import type { FleetTab } from "./use-fleet-tabs";
import { useMotorcycleActions } from "./use-motorcycle-actions";
import { useMotorcycleMenu } from "./use-motorcycle-menu";

interface Props {
  motorcycle: MotorcycleDetail;
  scope: FleetRecordScope;
  operations: ReturnType<typeof useFleetOperations>;
  error: unknown;
  onRetry: () => void;
  isRefreshing: boolean;
}
function historyActions(props: Props) {
  return {
    scope: props.scope,
    canManage: canFleetAction(props.scope, props.motorcycle.center, "motorcycle.manage"),
    canClear:
      canFleetAction(props.scope, props.motorcycle.center, "motorcycle.service_clear") &&
      canFleetAction(props.scope, props.motorcycle.center, "field.upload"),
    isUnverified: props.isRefreshing || props.error !== null || !!props.motorcycle.voided_at,
    onClear: props.operations.openClear,
  };
}
function MotorcycleBody({ screen, tab }: { screen: Props; tab: FleetTab }) {
  if (tab === "summary") return <MotorcycleSummary motorcycle={screen.motorcycle} />;
  if (tab === "uses")
    return <MotorcycleUses motorcycle={screen.motorcycle.id} scope={screen.scope} />;
  return (
    <FleetHistory
      key={`${screen.scope.context}|${screen.motorcycle.id}|${tab}`}
      motorcycle={screen.motorcycle.id}
      tab={tab}
      actions={historyActions(screen)}
    />
  );
}
/** Header actions: print the label (not for voided ones), the "⋯" menu, then the service (primary). */
function HeaderActions({
  screen,
  menu,
}: {
  screen: Props;
  menu: ReturnType<typeof useMotorcycleMenu>;
}) {
  const { t } = useTranslation();
  const { motorcycle, scope, operations } = screen;
  return (
    <>
      {motorcycle.voided_at === null && <PrintLabelLink kind="motorcycle" code={motorcycle.code} />}
      <OverflowMenu actions={menu} />
      {canFleetAction(scope, motorcycle.center, "motorcycle.manage") && (
        <GuardedButton
          blockedReason={operations.isUnverified ? t("fleet.action.blocked") : null}
          onClick={operations.openService}
        >
          {t("fleet.action.service")}
        </GuardedButton>
      )}
    </>
  );
}
/** W21 on the record template: tabs (summary, histories, uses) in the main column, identity on the rail. */
export function MotorcycleScreen(props: Props) {
  const { t } = useTranslation();
  const tabs = useFleetTabs();
  const { motorcycle, error, isRefreshing, operations, scope } = props;
  const actions = useMotorcycleActions(motorcycle, error !== null || isRefreshing);
  const menu = useMotorcycleMenu(actions, props.onRetry);
  const isVerified = error === null && !isRefreshing;
  const status = motorcycleStatus(motorcycle);
  return (
    <RecordPage
      code={motorcycle.code}
      kind={t("discovery.typeOne.motorcycle")}
      status={isVerified ? <StatusBadge domain="motorcycle" state={status} /> : undefined}
      actions={<HeaderActions screen={props} menu={menu} />}
      notices={<MotorcycleNotices {...props} />}
      rail={<MotorcycleIdentity motorcycle={motorcycle} />}
    >
      <FleetTabs code={motorcycle.code} />
      <MotorcycleBody screen={props} tab={tabs.tab} />
      <MotorcycleActionDialogs motorcycle={motorcycle} actions={actions} />
      <FleetRecordOperations scope={scope} operations={operations} />
    </RecordPage>
  );
}
