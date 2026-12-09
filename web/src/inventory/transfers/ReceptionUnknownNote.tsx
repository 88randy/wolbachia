import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "../../components/ui/textarea";
import { NOTE_MAX_LENGTH } from "./transfer-reception";

/** The observation's note: required while no right label corrects the unknown one. */
export function ReceptionUnknownNote(props: {
  value: string;
  isRequired: boolean;
  isDisabled: boolean;
  onChange: (note: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold text-ink">
        {t("transfers.unknown.note")}
      </label>
      <Textarea
        id={id}
        maxLength={NOTE_MAX_LENGTH}
        required={props.isRequired}
        disabled={props.isDisabled}
        value={props.value}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          props.onChange(event.currentTarget.value);
        }}
      />
      <p id={`${id}-hint`} className="m-0 text-caption text-ink-2">
        {t("transfers.unknown.noteHint", { max: NOTE_MAX_LENGTH })}
      </p>
    </div>
  );
}
