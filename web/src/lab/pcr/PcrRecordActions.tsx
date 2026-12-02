import { Link } from "@tanstack/react-router";
import { Check, CheckCheck, PackageCheck, Truck, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { OverflowMenu } from "../../components/templates/OverflowMenu";
import type { OverflowAction } from "../../components/templates/OverflowMenu";
import { useCan } from "../../session/use-can";
import { Button } from "../../ui/Button";
import { buttonVariants } from "../../ui/button-variants";
import { PCR_MANAGE } from "./pcr-api";
import type { PcrDetail } from "./pcr-api";
import { NEXT_ACTION } from "./pcr-status";
import { usePcrCommand } from "./use-pcr-command";

export type PcrDialog = "ship" | "receive" | "undo" | "void" | { resultId: string } | null;

const ACTION_ICON = {
  ready: <PackageCheck aria-hidden="true" />,
  ship: <Truck aria-hidden="true" />,
  receive: <CheckCheck aria-hidden="true" />,
  close: <Check aria-hidden="true" />,
} as const;

export function isLive(batch: PcrDetail) {
  return batch.status !== "voided" && batch.status !== "closed";
}

function ResultsLink({ code, primary }: { code: string; primary: boolean }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/lab/pcr/$code/results"
      params={{ code }}
      className={buttonVariants({ variant: primary ? "primary" : "secondary" })}
    >
      <Upload aria-hidden="true" />
      {t("pcr.action.results")}
    </Link>
  );
}

interface ActionProps {
  batch: PcrDetail;
  onDialog: (dialog: PcrDialog) => void;
}

/** The one next step of the flow; shipping and reception ask for their details first. */
function NextStep({ batch, onDialog }: ActionProps) {
  const { t } = useTranslation();
  const command = usePcrCommand(batch);
  const next = NEXT_ACTION[batch.status];
  if (!next) return null;
  if (next === "results") return <ResultsLink code={batch.code} primary />;
  return (
    <Button
      leadingIcon={ACTION_ICON[next]}
      loading={command.isPending}
      onClick={() => {
        if (next === "ship" || next === "receive") onDialog(next);
        else command.run({ kind: next });
      }}
    >
      {t(`pcr.action.${next}`)}
    </Button>
  );
}

function useMoreActions(batch: PcrDetail, onDialog: (dialog: PcrDialog) => void) {
  const { t } = useTranslation();
  if (!isLive(batch)) return [];
  return [
    {
      id: "undo",
      label: t("pcr.action.undo"),
      disabled: batch.status === "preparing",
      onSelect: () => {
        onDialog("undo");
      },
    },
    {
      id: "void",
      label: t("pcr.action.void"),
      destructive: true,
      onSelect: () => {
        onDialog("void");
      },
    },
  ] satisfies OverflowAction[];
}

/** Record actions (with `pcr.manage` only): "⋯" (undo, void), corrected results, next step last. */
export function PcrRecordActions({ batch, onDialog }: ActionProps) {
  const more = useMoreActions(batch, onDialog);
  if (!useCan()(PCR_MANAGE)) return null;
  return (
    <>
      <OverflowMenu actions={more} />
      {batch.status === "results_received" && <ResultsLink code={batch.code} primary={false} />}
      <NextStep batch={batch} onDialog={onDialog} />
    </>
  );
}
