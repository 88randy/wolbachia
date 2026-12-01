import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { MoveQuadrantForm } from "./MoveQuadrantForm";

interface Props {
  row: Schemas["Assignment"];
  options: readonly { value: string; label: string }[];
  isDisabled: boolean;
  isSaving: boolean;
  onMove: (courier: string | null) => void;
}

function useMoveDialog({ row, isDisabled, onMove }: Props) {
  const [isOpen, setOpen] = useState(false);
  const [chosen, setChosen] = useState("");
  const close = () => {
    setOpen(false);
  };
  const confirm = () => {
    close();
    onMove(chosen === "none" ? null : chosen);
  };
  return {
    dialog: {
      open: isOpen,
      onOpenChange: (open: boolean) => {
        setOpen(open);
        if (open) setChosen("");
      },
    },
    form: {
      id: `move-${row.quadrant}`,
      chosen,
      onChoose: setChosen,
      onCancel: close,
      onConfirm: confirm,
      isDisabled,
    },
  };
}

/** Keyboard alternative to dragging; both submit the same retained assignment revision. */
export function MoveQuadrantDialog(props: Props) {
  const { t } = useTranslation();
  const form = useMoveDialog(props);
  const unassigned =
    props.row.courier === null ? [] : [{ value: "none", label: t("scheduling.assign.unassign") }];
  return (
    <Dialog
      {...form.dialog}
      title={t("scheduling.assign.moveTitle", { code: props.row.code })}
      description={t("scheduling.assign.pendingNote")}
      trigger={
        <Button
          id={`move-trigger-${props.row.quadrant}`}
          variant="secondary"
          disabled={props.isDisabled}
          loading={props.isSaving}
          aria-label={t("scheduling.assign.moveAria", { code: props.row.code })}
        >
          {t("scheduling.assign.move")}
        </Button>
      }
    >
      <MoveQuadrantForm {...form.form} choices={[...props.options, ...unassigned]} />
    </Dialog>
  );
}
