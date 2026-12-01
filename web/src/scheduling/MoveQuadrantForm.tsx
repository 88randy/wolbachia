import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { DialogFooter } from "../ui/DialogFooter";
import { SelectMenu } from "../ui/SelectMenu";

interface Props {
  id: string;
  chosen: string;
  choices: readonly { value: string; label: string }[];
  onChoose: (courier: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  isDisabled: boolean;
}

export function MoveQuadrantForm(props: Props) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="flex flex-col gap-2">
        <label htmlFor={props.id} className="text-sm font-semibold">
          {t("scheduling.assign.moveTo")}
        </label>
        <SelectMenu
          id={props.id}
          value={props.chosen}
          options={props.choices}
          onValueChange={props.onChoose}
        />
      </div>
      <DialogFooter>
        <Button variant="tertiary" onClick={props.onCancel}>
          {t("common.actions.cancel")}
        </Button>
        <Button disabled={props.chosen === "" || props.isDisabled} onClick={props.onConfirm}>
          {t("scheduling.assign.moveConfirm")}
        </Button>
      </DialogFooter>
    </div>
  );
}
