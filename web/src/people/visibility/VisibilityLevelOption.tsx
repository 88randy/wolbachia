import { useTranslation } from "react-i18next";
import type { VisibilityLevel } from "./visibility-parts";

interface Props {
  id: string;
  name: string;
  level: VisibilityLevel;
  isChecked: boolean;
  onChoose: () => void;
}

/** One radio with its label and a one-line hint the input is described by. */
export function VisibilityLevelOption({ id, name, level, isChecked, onChoose }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-2.5 text-label text-ink">
      <input
        id={id}
        type="radio"
        name={name}
        value={level}
        checked={isChecked}
        aria-describedby={`${id}-hint`}
        onChange={onChoose}
      />
      <div className="flex min-w-0 flex-col">
        <label htmlFor={id} className="font-medium">
          {t(`trainings.visibility.level.${level}`)}
        </label>
        <span id={`${id}-hint`} className="text-ink-2">
          {t(`trainings.visibility.level.${level}Hint`)}
        </span>
      </div>
    </div>
  );
}
