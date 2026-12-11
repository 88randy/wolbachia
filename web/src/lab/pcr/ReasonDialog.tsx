import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PcrDialogShell } from "./PcrDialogShell";
import { ReasonField } from "./ReasonField";
import type { ControlledProps } from "./pcr-dialog-types";
import type { PcrCommand } from "./pcr-commands";
import { usePcrCommand } from "./use-pcr-command";

interface ReasonDialogProps extends ControlledProps {
  mode: "undo" | "void" | { resultId: string };
}

const COPY = {
  undo: ["pcr.reason.undoTitle", "pcr.reason.undoDescription", "pcr.action.undo"],
  void: ["pcr.reason.voidTitle", "pcr.reason.voidDescription", "pcr.action.void"],
  voidResult: [
    "pcr.reason.voidResultTitle",
    "pcr.reason.voidResultDescription",
    "pcr.detail.voidResult",
  ],
} as const;

function reasonCommand(mode: ReasonDialogProps["mode"], reason: string): PcrCommand {
  if (typeof mode === "string") return { kind: mode, reason };
  return { kind: "void_result", result_id: mode.resultId, reason };
}

/** Undo the last step, void the batch or void one result: always with a reason. */
export function ReasonDialog({ batch, open, onOpenChange, mode }: ReasonDialogProps) {
  const { t } = useTranslation();
  const command = usePcrCommand(batch, () => {
    onOpenChange(false);
  });
  const [reason, setReason] = useState("");
  const [title, description, action] = COPY[typeof mode === "string" ? mode : "voidResult"];
  const isShort = reason.trim().length < 10;
  const submit = () => {
    if (!isShort) command.run(reasonCommand(mode, reason.trim()));
  };
  return (
    <PcrDialogShell
      title={t(title)}
      description={t(description)}
      open={open}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      error={command.error}
      submit={{
        label: t(action),
        loading: command.isPending,
        destructive: true,
        ariaDisabled: isShort,
      }}
    >
      <ReasonField value={reason} onChange={setReason} />
    </PcrDialogShell>
  );
}
