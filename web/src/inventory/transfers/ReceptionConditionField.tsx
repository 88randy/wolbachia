import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { TextField } from "../../forms/TextField";
import type { ReadingDraft } from "./transfer-reception";
import type { useTransferReception } from "./use-transfer-reception";

const LABELS = {
  time: "conditions.field.time",
  temperature_c: "conditions.field.temperature",
  humidity_pct: "conditions.field.humidity",
} as const satisfies Record<keyof ReadingDraft, MessageKey>;

/** The time of day (organization clock) or one measured value of the reading `readingKey`. */
export function ReceptionConditionField(props: {
  readingKey: string;
  name: keyof ReadingDraft;
  model: ReturnType<typeof useTransferReception>;
  hint?: string | undefined;
  isDisabled: boolean;
}) {
  const { t } = useTranslation();
  const { model, readingKey, name } = props;
  const isTime = name === "time";
  return (
    <TextField
      id={`reception-${readingKey}-${name}`}
      label={t(LABELS[name])}
      type={isTime ? "time" : "number"}
      step={isTime ? undefined : "any"}
      hint={props.hint}
      required
      disabled={props.isDisabled}
      value={model.draft.readings[readingKey]?.[name] ?? ""}
      onChange={(event) => {
        model.setReadingValue(readingKey, { [name]: event.target.value });
      }}
    />
  );
}
