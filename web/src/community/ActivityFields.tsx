import { useTranslation } from "react-i18next";
import { OptionPicker } from "../forms/OptionPicker";
import type { PickerOption } from "../forms/OptionPicker";
import { TextField } from "../forms/TextField";
import type { ActivityDraft, ActivityField } from "./use-activity-form";

interface Props {
  idBase: string;
  draft: ActivityDraft;
  errors: readonly ActivityField[];
  isOther: boolean;
  isSaving: boolean;
  types: readonly PickerOption[];
  zones: readonly PickerOption[];
  onChange: (field: ActivityField, value: string) => void;
}

type FieldsProps = Pick<Props, "idBase" | "draft" | "errors" | "onChange">;

function useRequiredError(errors: readonly ActivityField[]) {
  const { t } = useTranslation();
  return (field: ActivityField) =>
    errors.includes(field) ? t("community.form.required") : undefined;
}

function OtherTextField({ idBase, draft, errors, onChange }: FieldsProps) {
  const { t } = useTranslation();
  const error = useRequiredError(errors);
  return (
    <TextField
      id={`${idBase}-other`}
      label={t("community.form.other")}
      value={draft.otherText}
      maxLength={200}
      error={error("otherText")}
      onChange={(event) => {
        onChange("otherText", event.currentTarget.value);
      }}
    />
  );
}

function TypeFields(props: FieldsProps & Pick<Props, "isOther" | "isSaving" | "types">) {
  const { idBase, draft, errors, isOther, isSaving, types, onChange } = props;
  const { t } = useTranslation();
  const error = useRequiredError(errors);
  return (
    <>
      <OptionPicker
        id={`${idBase}-type`}
        label={t("community.form.type")}
        placeholder={t("community.form.typePlaceholder")}
        value={draft.typeId}
        options={types}
        disabled={isSaving}
        invalid={errors.includes("typeId")}
        error={error("typeId")}
        onChange={(value) => {
          onChange("typeId", value);
        }}
      />
      {isOther && <OtherTextField {...props} />}
    </>
  );
}

function ZoneField(props: FieldsProps & Pick<Props, "isSaving" | "zones">) {
  const { idBase, draft, errors, isSaving, zones, onChange } = props;
  const { t } = useTranslation();
  const error = useRequiredError(errors);
  return (
    <OptionPicker
      id={`${idBase}-zone`}
      label={t("community.form.zone")}
      placeholder={t("community.form.zonePlaceholder")}
      value={draft.zoneId}
      options={zones}
      disabled={isSaving}
      invalid={errors.includes("zoneId")}
      error={error("zoneId")}
      onChange={(value) => {
        onChange("zoneId", value);
      }}
    />
  );
}

function CountFields({ idBase, draft, errors, onChange }: FieldsProps) {
  const { t } = useTranslation();
  const error = useRequiredError(errors);
  return (
    <>
      <TextField
        id={`${idBase}-attendance`}
        label={t("community.form.attendance")}
        inputMode="numeric"
        value={draft.attendance}
        error={errors.includes("attendance") ? t("community.form.attendanceInvalid") : undefined}
        onChange={(event) => {
          onChange("attendance", event.currentTarget.value);
        }}
      />
      <TextField
        id={`${idBase}-agreements`}
        label={t("community.form.agreements")}
        hint={t("community.form.agreementsHint")}
        value={draft.agreements}
        maxLength={1000}
        error={error("agreements")}
        onChange={(event) => {
          onChange("agreements", event.currentTarget.value);
        }}
      />
    </>
  );
}

/** Type and zone are chosen by name; attendance is a number; no field takes a neighbor's data. */
export function ActivityFields(props: Props) {
  return (
    <>
      <TypeFields {...props} />
      <ZoneField {...props} />
      <CountFields {...props} />
    </>
  );
}
