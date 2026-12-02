import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { useCan } from "../session/use-can";
import { useRetryWindow } from "../quadrants/geography/use-retry-window";
import { InventoryFormFeedback } from "./InventoryFormFeedback";
import { useInventoryWrite } from "./use-inventory-write";
import type { InventoryRecord } from "./inventory-links";

interface RetireConfirmProps {
  record: Schemas["Supply"];
  write: ReturnType<typeof useInventoryWrite>;
  disabled: boolean;
}

function retirementSnapshot(record: Schemas["Supply"]) {
  return { id: record.id, revision: record.revision, label: record.label };
}

function useRetirementReview({ record, write }: Pick<RetireConfirmProps, "record" | "write">) {
  const [reviewed, setReviewed] = useState(() => retirementSnapshot(record));
  const open = () => {
    setReviewed(retirementSnapshot(record));
  };
  const retire = () => {
    void write.send({
      kind: "deactivate",
      id: reviewed.id,
      body: { expected_revision: reviewed.revision },
    });
  };
  return { reviewed, open, retire };
}

function RetireConfirm(props: RetireConfirmProps) {
  const { t } = useTranslation();
  const review = useRetirementReview(props);
  const consequence = [
    t("inventory.state.deactivate"),
    review.reviewed.label,
    t("inventory.field.revision") + ": " + String(review.reviewed.revision),
  ].join(" · ");
  const trigger = (
    <Button variant="secondary" disabled={props.disabled} onClick={review.open}>
      {t("inventory.action.deactivate")}
    </Button>
  );
  return (
    <ConfirmDialog
      trigger={trigger}
      title={t("inventory.action.deactivate")}
      consequence={consequence}
      actionLabel={t("inventory.action.deactivate")}
      onConfirm={review.retire}
    />
  );
}

function useRetirement(record: InventoryRecord) {
  const allowed = useCan()("supply_type.deactivate");
  const write = useInventoryWrite(undefined, { kind: "supplies", code: record.code });
  const { failure, clearFailure } = write;
  const cooling = useRetryWindow(failure?.retryAt ?? 0);
  const retired = "is_active" in record && !record.is_active;
  useEffect(() => {
    if (retired && failure?.uncertain) clearFailure();
  }, [retired, failure, clearFailure]);
  const blocked =
    write.isBusy || cooling || failure?.conflict === true || failure?.uncertain === true;
  return { allowed, write, retired, blocked };
}

interface RetirementProps {
  record: InventoryRecord;
  verifying: boolean;
  refresh: () => void;
}

/**
 * "Deactivate" a supply: a header action with its confirmation (the supply is retired, never
 * deleted), and its failure feedback beside it. Hidden without `supply_type.deactivate`.
 */
export function RetireSupply({ record, verifying, refresh }: RetirementProps) {
  const { allowed, write, retired, blocked } = useRetirement(record);
  if (!("label" in record) || !allowed) return null;
  return (
    <>
      <RetireConfirm record={record} write={write} disabled={retired || verifying || blocked} />
      <InventoryFormFeedback
        failure={write.failure}
        invalid={false}
        disabled={verifying}
        onReview={write.clearFailure}
        onReconcile={refresh}
      />
    </>
  );
}
