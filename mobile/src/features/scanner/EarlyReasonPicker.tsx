import { CalendarClock } from "lucide-react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { ChoiceRow } from "../field-ui/ChoiceRow.tsx";
import { ShiftField } from "../shift-open/ShiftField.tsx";
import { visibleLength } from "../ovitrap-check/domain.ts";
import type { EarlyReason } from "../ovitrap-check/types.ts";
import type { ChecklistItem } from "../shift-open/domain.ts";

interface PickerProps {
  readonly reasons: readonly ChecklistItem[];
  readonly reason: EarlyReason;
  readonly onChange: (reason: EarlyReason) => void;
}

/** Continue needs a chosen reason when the catalog offers some, and Other needs its note. */
export function canContinueEarly(reasons: readonly ChecklistItem[], reason: EarlyReason): boolean {
  if (reasons.length === 0) return true;
  const chosen = reasons.find((item) => item.code === reason.earlyReasonCode);
  return Boolean(chosen && (!chosen.is_other || visibleLength(reason.earlyReasonNote) > 0));
}

function EarlyReasonOptions({ reasons, reason, onChange }: PickerProps) {
  const locale = useLocale();
  return reasons.map((item) => (
    <ChoiceRow
      key={item.code}
      icon={CalendarClock}
      label={locale === "en" && item.label_en ? item.label_en : item.label_es}
      isSelected={item.code === reason.earlyReasonCode}
      onPress={() => {
        onChange({
          earlyReasonCode: item.code,
          earlyReasonNote: item.is_other ? reason.earlyReasonNote : "",
        });
      }}
    />
  ));
}

/** The downloaded `early-capture-reason` choices (#391); Other opens its note. */
export function EarlyReasonPicker(props: PickerProps) {
  const { reasons, reason, onChange } = props;
  const t = useT();
  const chosen = reasons.find((item) => item.code === reason.earlyReasonCode);
  return (
    <>
      <AppText variant="label">{t("field.scan.earlyReasonLabel")}</AppText>
      <EarlyReasonOptions {...props} />
      {chosen?.is_other ? (
        <ShiftField
          label={t("field.scan.earlyReasonNote")}
          value={reason.earlyReasonNote}
          onChange={(earlyReasonNote) => {
            onChange({ ...reason, earlyReasonNote });
          }}
        />
      ) : null}
      <AppText variant="caption">{t("field.scan.earlyReviewHint")}</AppText>
    </>
  );
}
