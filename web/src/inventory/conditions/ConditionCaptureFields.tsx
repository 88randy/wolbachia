import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { todayIn } from "../../format/time-zone";
import { DateField } from "../../ui/DateField";
import { ConditionCaptureField } from "./ConditionCaptureField";
import type { useConditionCapture } from "./use-condition-capture";

/** Day and time on the organization's clock (today by default), then temperature and humidity. */
export function ConditionCaptureFields({
  capture,
  timeZone,
}: {
  capture: ReturnType<typeof useConditionCapture>;
  timeZone: string;
}) {
  const { t } = useTranslation();
  const today = todayIn(timeZone);
  return (
    <FieldGrid>
      <DateField
        id="condition-day"
        label={t("conditions.field.day")}
        value={capture.values.day || today}
        disabled={capture.state.busy || capture.state.uncertain}
        onChange={(day) => {
          capture.setValues((previous) => ({ ...previous, day }));
        }}
      />
      {(["time", "temperature_c", "humidity_pct"] as const).map((field) => (
        <ConditionCaptureField key={field} field={field} capture={capture} />
      ))}
    </FieldGrid>
  );
}
