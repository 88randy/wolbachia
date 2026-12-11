import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RecordPage } from "../components/kit/RecordPage";
import { StatusBadge } from "../components/kit/StatusBadge";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { Refreshing } from "../ui/Refreshing";
import { Button } from "../ui/Button";
import { useBreadcrumbLabel } from "../shell/breadcrumb-labels";
import { useShiftRecord } from "./use-shift-record";
import { validationState } from "./shift-validation";
import type { ShiftDetail } from "./shift-validation";
import { ShiftFacts } from "./ShiftFacts";
import { ShiftMotorcycleUses } from "./ShiftMotorcycleUses";
import { ShiftTimeline } from "./ShiftTimeline";
import { ShiftActions } from "./ShiftActions";
import { ShiftBlockerNotices } from "./ShiftBlockerNotices";
import { ShiftRoute } from "./ShiftRoute";
import { ShiftWorkSummaryCard } from "./work-summary/ShiftWorkSummaryCard";

interface RecordProps {
  shift: ShiftDetail;
  readSequence: number;
  isReady: boolean;
  canValidate: boolean;
  isFetching: boolean;
  isError: boolean;
  refresh: () => void;
}

/** W29 on the record template: the route and history in the main column, facts and decision on the rail. */
export function ShiftRecord({ id, reference }: { id: string; reference: string }) {
  const { query, refresh, isReady, canValidate } = useShiftRecord(id);
  useBreadcrumbLabel(`/operations/shifts/${reference}`, query.data?.shift?.code);
  if (!query.data) return query.isError ? <ErrorState onRetry={refresh} /> : <CardSkeleton />;
  const { shift, readSequence } = query.data;
  if (shift === null) return <ErrorState onRetry={refresh} />;
  return (
    <ShiftRecordView
      {...{ shift, readSequence, isReady, canValidate, refresh }}
      isFetching={query.isFetching}
      isError={query.isError}
    />
  );
}

/** The validation state, plus whether the courier still owes an answer to an observation. */
function ShiftStatus({ shift }: { shift: ShiftDetail }) {
  const courier = shift.validation.courier_state;
  return (
    <>
      <StatusBadge domain="shift" state={validationState(shift)} />
      {courier !== null && <StatusBadge domain="shiftCourier" state={courier} />}
    </>
  );
}

function ShiftRecordActions(props: RecordProps) {
  const { shift, readSequence, isReady, canValidate, refresh } = props;
  const { t } = useTranslation();
  return (
    <>
      <Button variant="ghost" leadingIcon={<RefreshCw aria-hidden="true" />} onClick={refresh}>
        {t("shift.action.refresh")}
      </Button>
      {canValidate && <ShiftActions shift={shift} isReady={isReady} readSequence={readSequence} />}
    </>
  );
}

function ShiftRecordNotices(props: RecordProps) {
  const { shift, isReady, canValidate, isFetching, isError, refresh } = props;
  return (
    <>
      {isFetching && <Refreshing />}
      {isError && <ErrorState onRetry={refresh} />}
      {canValidate && <ShiftBlockerNotices shift={shift} isReady={isReady} />}
    </>
  );
}

function ShiftRecordView(props: RecordProps) {
  const { shift } = props;
  const { t } = useTranslation();
  return (
    <RecordPage
      code={shift.code}
      kind={t("shift.page.detail")}
      status={<ShiftStatus shift={shift} />}
      actions={<ShiftRecordActions {...props} />}
      notices={<ShiftRecordNotices {...props} />}
      rail={<ShiftFacts shift={shift} />}
      history={<ShiftTimeline shift={shift} />}
      related={<ShiftMotorcycleUses uses={shift.motorcycle_uses} />}
    >
      <ShiftRoute shiftId={shift.id} />
      <ShiftWorkSummaryCard shiftId={shift.id} />
    </RecordPage>
  );
}
