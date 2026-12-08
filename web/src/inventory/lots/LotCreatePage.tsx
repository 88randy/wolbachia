import { useNavigate } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useCan } from "../../session/use-can";
import { useDocumentTitle } from "../../shell/use-document-title";
import { InventoryCreateGate } from "../InventoryCreateGate";
import type { InventoryRecord } from "../inventory-links";
import { LotReceivedLabels } from "./LotReceivedLabels";

const isLot = (record: InventoryRecord): record is Schemas["Lot"] => "label_state" in record;

/**
 * W10, receive supplies: the arrival of one lot, on the kit form template. Whoever may label
 * lots continues to "print and confirm the labels" in the same flow; the rest opens the lot.
 */
export function LotCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canLabel = useCan()("lot.label");
  const [received, setReceived] = useState<Schemas["Lot"] | undefined>();
  useDocumentTitle(t("inventory.page.newLot"));
  if (received)
    return (
      <LotReceivedLabels
        lot={received}
        onAnother={() => {
          setReceived(undefined);
        }}
      />
    );
  return (
    <PageShell>
      <PageHeader title={t("inventory.page.newLot")} />
      <InventoryCreateGate
        kind="lots"
        onSaved={(record) => {
          if (canLabel && isLot(record)) setReceived(record);
          else void navigate({ to: "/inventory/lots/$code", params: { code: record.code } });
        }}
      />
    </PageShell>
  );
}
