import { useTranslation } from "react-i18next";
import type { ChangeEvent } from "react";
import { TextField } from "../../forms/TextField";
import type { CaptureValues, useConditionCapture } from "./use-condition-capture";
const LABELS = {
  time: "conditions.field.time",
  temperature_c: "conditions.field.temperature",
  humidity_pct: "conditions.field.humidity",
} as const;
/** The time of day (on the organization's clock) and the two measured values. */
export function ConditionCaptureField({
  field,
  capture,
}: {
  field: Exclude<keyof CaptureValues, "day">;
  capture: ReturnType<typeof useConditionCapture>;
}) {
  const { t } = useTranslation();
  const isTime = field === "time";
  const error = capture.state.errors[field];
  return (
    <TextField
      id={`condition-${field}`}
      label={t(LABELS[field])}
      type={isTime ? "time" : "number"}
      step={isTime ? undefined : "any"}
      // The browser draws the time control; the hint says what it holds.
      hint={isTime ? t("conditions.field.timeFormat") : undefined}
      required
      disabled={capture.state.busy || capture.state.uncertain}
      value={capture.values[field]}
      error={error ? t(error) : undefined}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        capture.setValues((previous) => ({ ...previous, [field]: event.target.value }));
      }}
    />
  );
}
