import { Link } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import { Printer } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { Section } from "../../components/kit/Section";
import { TextField } from "../../forms/TextField";
import { Button } from "../../ui/Button";
import { buttonVariants } from "../../ui/button-variants";
import { LabelConfirmScan } from "../labels/LabelConfirmScan";
import { PrintStatus } from "../labels/PrintStatus";
import { MAX_LOT_LABELS } from "../labels/label-server";
import { useLabelConfirm } from "../labels/use-label-confirm";
import type { LotLabelPrint } from "../labels/use-lot-label-print";
import { useLotLabelPrint } from "../labels/use-lot-label-print";

type Lot = Schemas["Lot"];

/** One label per handling unit received: the quantity when it is a whole number, else one. */
export function defaultLabelCount(quantity: string | null): number {
  const units = Math.round(Number(quantity));
  return Number.isFinite(units) ? Math.min(Math.max(units, 1), MAX_LOT_LABELS) : 1;
}

function parseCount(text: string): number | undefined {
  const count = Number(text);
  return /^\d+$/.test(text) && count >= 1 && count <= MAX_LOT_LABELS ? count : undefined;
}

function CountField(props: { text: string; isInvalid: boolean; onChange: (text: string) => void }) {
  const { t } = useTranslation();
  return (
    <TextField
      id={useId()}
      label={t("labelFlow.received.units")}
      hint={t("labelFlow.received.unitsHint")}
      type="number"
      inputMode="numeric"
      min={1}
      max={MAX_LOT_LABELS}
      value={props.text}
      error={
        props.isInvalid ? t("inventory.labels.newCountInvalid", { max: MAX_LOT_LABELS }) : undefined
      }
      onChange={(event) => {
        props.onChange(event.target.value);
      }}
    />
  );
}

/** How many labels to print and the Print button that records them on the server. */
function PrintStep({ lot, printer }: { lot: Lot; printer: LotLabelPrint }) {
  const { t } = useTranslation();
  const [text, setText] = useState(() => String(defaultLabelCount(lot.quantity)));
  const count = parseCount(text);
  const print = () => {
    if (count !== undefined) void printer.print({ lots: [lot], copies: count, paper: "label" });
  };
  return (
    <Section>
      <div className="flex max-w-lg flex-col gap-3">
        <CountField text={text} isInvalid={count === undefined} onChange={setText} />
        <div>
          <Button
            leadingIcon={<Printer aria-hidden="true" />}
            disabled={count === undefined || printer.state.status === "busy"}
            onClick={print}
          >
            {t("labelFlow.print.withCount", { count: count ?? 0 })}
          </Button>
        </div>
        <PrintStatus state={printer.state} />
      </div>
    </Section>
  );
}

function OpenLotLink({ code }: { code: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/inventory/lots/$code"
      params={{ code }}
      className={buttonVariants({ variant: "secondary" })}
    >
      {t("labelFlow.received.open")}
    </Link>
  );
}

/**
 * Step after receiving a lot (W10): print its labels and scan one stuck on, in the same flow.
 * Printing records the receipt on the server; the scan confirms the label was applied.
 */
export function LotReceivedLabels({ lot, onAnother }: { lot: Lot; onAnother: () => void }) {
  const { t } = useTranslation();
  const confirm = useLabelConfirm();
  const printer = useLotLabelPrint();
  return (
    <PageShell>
      <PageHeader
        title={t("labelFlow.received.title", { code: lot.code })}
        description={t("labelFlow.received.description")}
        actions={<OpenLotLink code={lot.code} />}
      />
      <PrintStep lot={lot} printer={printer} />
      {printer.state.status === "done" && <LabelConfirmScan model={confirm} />}
      <div>
        <Button variant="secondary" onClick={onAnother}>
          {t("labelFlow.received.another")}
        </Button>
      </div>
    </PageShell>
  );
}
