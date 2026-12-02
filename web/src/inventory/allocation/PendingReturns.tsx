import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useLanguage } from "../../i18n/use-language";
import { Button } from "../../ui/Button";
import { formatInventoryQuantity } from "../format-inventory-quantity";
import { useLocationNames } from "../use-location-names";
import { lotLabel } from "./allocation-labels";
import type { AllocationScope, Reconciliation } from "./allocation-query";
import { ReturnAcceptForm } from "./ReturnAcceptForm";
import type { PendingReturn } from "./use-return-accept";

interface PendingReturnsProps {
  scope: AllocationScope;
  reconciliation: Reconciliation;
  lots: readonly Schemas["Lot"][] | undefined;
  courierName: string;
}

/** W16 itself requires `inventory.reconcile`, the permission accepting needs (the server rechecks). */
function AcceptButton({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <Button size="sm" variant="secondary" onClick={onOpen}>
      {t("allocation.return.accept")}
    </Button>
  );
}

/** Lot, then quantity left to accept → declared destination. */
function ReturnSummary({ item, lots }: { item: PendingReturn; lots: PendingReturnsProps["lots"] }) {
  const { language } = useLanguage();
  const nameOfLocation = useLocationNames();
  const quantity = formatInventoryQuantity(item.remaining, language);
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-label font-medium text-ink">{lotLabel(lots, item.lot_id)}</span>
      <span className="text-caption text-ink-2">
        {`${quantity} → ${nameOfLocation(item.destination_id) ?? "—"}`}
      </span>
    </div>
  );
}

function ReturnLine(props: PendingReturnsProps & { item: PendingReturn }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex items-center justify-between gap-3">
        <ReturnSummary item={props.item} lots={props.lots} />
        {!isOpen && (
          <AcceptButton
            onOpen={() => {
              setOpen(true);
            }}
          />
        )}
      </div>
      {isOpen && (
        <ReturnAcceptForm
          {...props}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </li>
  );
}

/** The courier returns of this reconciliation still to accept into the warehouse (issue 445). */
export function PendingReturns(props: PendingReturnsProps) {
  const { t } = useTranslation();
  const items = props.reconciliation.pending_returns;
  return (
    <section className="flex flex-col gap-1" aria-label={t("allocation.return.title")}>
      <h3 className="m-0 text-label font-semibold text-ink">{t("allocation.return.title")}</h3>
      {items.length === 0 ? (
        <p className="m-0 text-label text-ink-2">{t("allocation.return.none")}</p>
      ) : (
        <ul className="m-0 list-none divide-y divide-line p-0">
          {items.map((item) => (
            <ReturnLine key={item.declaration_id} {...props} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}
