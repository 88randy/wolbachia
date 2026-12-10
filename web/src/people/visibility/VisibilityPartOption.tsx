import { useTranslation } from "react-i18next";
import type { PartCode } from "./visibility-parts";

interface Props {
  id: string;
  part: PartCode;
  isChecked: boolean;
  /** Always shown at every level: ticked and locked, with the reason in text. */
  isAlways: boolean;
  onToggle: (isOn: boolean) => void;
}

/** One checkbox with its label and a one-line hint the input is described by. */
export function VisibilityPartOption({ id, part, isChecked, isAlways, onToggle }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-2.5 text-label text-ink">
      <input
        id={id}
        type="checkbox"
        checked={isChecked}
        disabled={isAlways}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          onToggle(event.target.checked);
        }}
      />
      <div className="flex min-w-0 flex-col">
        <label htmlFor={id} className="font-medium">
          {isAlways
            ? `${t(`trainings.visibility.part.${part}`)} (${t("trainings.visibility.always")})`
            : t(`trainings.visibility.part.${part}`)}
        </label>
        <span id={`${id}-hint`} className="text-ink-2">
          {t(`trainings.visibility.part.${part}Hint`)}
        </span>
      </div>
    </div>
  );
}
