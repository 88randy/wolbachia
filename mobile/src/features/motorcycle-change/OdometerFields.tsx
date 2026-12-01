import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ShiftField } from "../shift-open/ShiftField.tsx";
import { isBelowLast } from "./domain.ts";
import type { ChangeDraft } from "./domain.ts";
import type { ChangePatch, ChangeState } from "./service.ts";

interface Props {
  readonly draft: ChangeDraft;
  readonly state: ChangeState;
  readonly onEdit: (patch: ChangePatch) => void;
}

/** Final kilometers of the old motorcycle, with the reading where its use started. */
function FromOdometer({ draft, state, onEdit }: Props) {
  const t = useT();
  return (
    <>
      <ShiftField
        label={t("motoChange.field.fromKm", { code: draft.fromCode })}
        value={draft.fromOdometer}
        numeric
        onChange={(fromOdometer) => {
          onEdit({ fromOdometer });
        }}
      />
      {Number.isFinite(state.startKm) ? (
        <AppText tone="secondary">{t("field.open.odometerLast", { km: state.startKm })}</AppText>
      ) : null}
    </>
  );
}

/** First kilometers of the new motorcycle, with its last reading; lower only warns. */
function ToOdometer({ draft, state, onEdit }: Props) {
  const t = useT();
  return (
    <>
      <ShiftField
        label={t("motoChange.field.toKm", { code: draft.toCode })}
        value={draft.toOdometer}
        numeric
        onChange={(toOdometer) => {
          onEdit({ toOdometer });
        }}
      />
      {state.lastKm === null ? null : (
        <AppText tone="secondary">{t("field.open.odometerLast", { km: state.lastKm })}</AppText>
      )}
      {isBelowLast(draft, state.lastKm) ? (
        <InfoNotice tone="warning" message={t("motoChange.warn.toBelowLast")} />
      ) : null}
    </>
  );
}

export function OdometerFields(props: Props) {
  return (
    <>
      <FromOdometer {...props} />
      <ToOdometer {...props} />
    </>
  );
}
