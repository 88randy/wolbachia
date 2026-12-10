import { useId } from "react";
import { useTranslation } from "react-i18next";
import { VisibilityLevelOption } from "./VisibilityLevelOption";
import { LEVELS } from "./visibility-parts";
import type { VisibilityLevel } from "./visibility-parts";

interface Props {
  value: VisibilityLevel;
  onChange: (level: VisibilityLevel) => void;
  isDisabled: boolean;
}

/** One level of detail, as a radio group the keyboard can walk with the arrow keys. */
export function VisibilityLevelField({ value, onChange, isDisabled }: Props) {
  const { t } = useTranslation();
  const name = useId();
  return (
    <fieldset disabled={isDisabled} className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
      <legend className="mb-1 p-0 text-label font-semibold text-ink">
        {t("trainings.visibility.level")}
      </legend>
      {LEVELS.map((level) => (
        <VisibilityLevelOption
          key={level}
          id={`${name}-${level}`}
          name={name}
          level={level}
          isChecked={value === level}
          onChoose={() => {
            onChange(level);
          }}
        />
      ))}
    </fieldset>
  );
}
