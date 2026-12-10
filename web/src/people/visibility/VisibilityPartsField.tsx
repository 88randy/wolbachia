import { useId } from "react";
import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { VisibilityPartOptions } from "./VisibilityPartOptions";
import type { PartCode } from "./visibility-parts";

interface Props {
  available: readonly PartCode[];
  always: readonly PartCode[];
  chosen: readonly PartCode[];
  onToggle: (part: PartCode, isOn: boolean) => void;
  isDisabled: boolean;
  /** The list is empty (the browser or the server said so): the field error is shown. */
  isMissing: boolean;
  /** A part the server did not recognize. */
  unknownPart: string | null;
}

function PartsError({ isMissing, unknownPart }: Pick<Props, "isMissing" | "unknownPart">) {
  const { t } = useTranslation();
  if (!isMissing && unknownPart === null) return null;
  return (
    <InlineNotice tone="critical">
      {isMissing
        ? t("trainings.visibility.partsRequired")
        : t("trainings.visibility.partUnknown", { part: unknownPart ?? "" })}
    </InlineNotice>
  );
}

/** The parts of the item; the always-shown ones are ticked and locked, with the reason in text. */
export function VisibilityPartsField(props: Props) {
  const { t } = useTranslation();
  const base = useId();
  const hasError = props.isMissing || props.unknownPart !== null;
  return (
    <fieldset
      disabled={props.isDisabled}
      aria-describedby={hasError ? `${base}-error` : undefined}
      className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0"
    >
      <legend className="mb-1 p-0 text-label font-semibold text-ink">
        {t("trainings.visibility.parts")}
      </legend>
      <p className="m-0 text-label text-ink-2">{t("trainings.visibility.partsHint")}</p>
      <VisibilityPartOptions
        idPrefix={base}
        available={props.available}
        always={props.always}
        chosen={props.chosen}
        onToggle={props.onToggle}
      />
      <div id={`${base}-error`} role="alert">
        <PartsError isMissing={props.isMissing} unknownPart={props.unknownPart} />
      </div>
    </fieldset>
  );
}
