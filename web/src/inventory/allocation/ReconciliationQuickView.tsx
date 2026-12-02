import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { FactList } from "../../components/kit/FactList";
import { QuickView, QuickViewPanel } from "../../components/kit/QuickView";
import { useFormatCalendarDate, useFormatNumber } from "../../format/use-formatters";
import { useCan } from "../../session/use-can";
import { buttonVariants } from "../../ui/button-variants";
import { InlineNotice } from "../../ui/InlineNotice";
import { Skeleton } from "../../ui/Skeleton";
import { courierLabel } from "./allocation-labels";
import type { AllocationScope, CourierEntry, Reconciliation } from "./allocation-query";
import { PendingReturns } from "./PendingReturns";
import { courierState } from "./use-assignment-route";

interface Directories {
  lots: readonly Schemas["Lot"][] | undefined;
  couriers: readonly CourierEntry[] | undefined;
}

function SeeDelivery({ reconciliation }: { reconciliation: Reconciliation }) {
  const { t } = useTranslation();
  const can = useCan();
  if (!can("inventory.allocate")) return null;
  const { assignment } = reconciliation;
  return (
    <Link
      to="/inventory/assignments/new"
      search={{ date: assignment.date }}
      state={courierState(assignment.courier_id)}
      className={buttonVariants({ variant: "secondary" })}
    >
      {t("allocation.reconciliation.menu.seeDelivery")}
    </Link>
  );
}

/** The day's supply discrepancy, opened by its record link (its code is too long to read here). */
function DiscrepancyLink({ code }: { code: string | null | undefined }) {
  const { t } = useTranslation();
  if (!code) return "—";
  return (
    <Link
      to="/inventory/discrepancies/$code"
      params={{ code }}
      className="font-medium text-action-strong hover:underline"
    >
      {t("allocation.reconciliation.openDiscrepancy")}
    </Link>
  );
}

function useFacts(reconciliation: Reconciliation, courier: string) {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const formatNumber = useFormatNumber();
  return [
    { id: "courier", label: t("allocation.reconciliation.courier"), value: courier },
    {
      id: "date",
      label: t("allocation.delivery.col.date"),
      value: formatDay(reconciliation.assignment.date),
    },
    {
      id: "lines",
      label: t("allocation.delivery.col.lines"),
      value: formatNumber(reconciliation.frame?.lines.length ?? 0),
    },
    {
      id: "discrepancy",
      label: t("allocation.reconciliation.discrepancyCode"),
      value: <DiscrepancyLink code={reconciliation.discrepancy_code} />,
    },
  ];
}

function Peek(props: { scope: AllocationScope; reconciliation: Reconciliation } & Directories) {
  const { reconciliation } = props;
  const courier = courierLabel(props.couriers, reconciliation.assignment.courier_id);
  const facts = useFacts(reconciliation, courier);
  return (
    <QuickViewPanel title={courier} actions={<SeeDelivery reconciliation={reconciliation} />}>
      <div className="flex flex-col gap-5">
        <FactList facts={facts} />
        <PendingReturns {...props} courierName={courier} />
      </div>
    </QuickViewPanel>
  );
}

function Pending({ isLoading }: { isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <QuickViewPanel>
      {isLoading ? <Skeleton /> : <InlineNotice>{t("kit.quickView.notOnPage")}</InlineNotice>}
    </QuickViewPanel>
  );
}

/**
 * The reconciliation of one courier and day beside the W16 table: its facts and the returns to
 * accept. Reconciliations have no human code, so `?peek` holds the id (issue 451 gap).
 */
export function ReconciliationQuickView(
  props: Directories & {
    scope: AllocationScope;
    reconciliations: readonly Reconciliation[];
    isLoading: boolean;
  },
) {
  const { t } = useTranslation();
  return (
    <QuickView kind={t("allocation.reconciliation.kind")}>
      {(id) => {
        const reconciliation = props.reconciliations.find((row) => row.id === id);
        if (!reconciliation) return <Pending isLoading={props.isLoading} />;
        return <Peek {...props} reconciliation={reconciliation} />;
      }}
    </QuickView>
  );
}
