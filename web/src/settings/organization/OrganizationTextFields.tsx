import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { TextField } from "../../forms/TextField";
import type { OrganizationFormController } from "./use-organization-form";
import { adminFieldErrorKey } from "./admin-error";
type Field =
  | "name"
  | "country"
  | "timezone"
  | "label_phone"
  | "support_contact"
  | "work_phone"
  | "emergency_phone";
interface Definition {
  field: Field;
  key: MessageKey;
  max: number;
  isReadOnly?: boolean;
  hint?: MessageKey;
}
const FIELDS: Definition[] = [
  { field: "name", key: "orgAdmin.organization.name", max: 200 },
  { field: "country", key: "orgAdmin.organization.country", max: 2, isReadOnly: true },
  { field: "timezone", key: "orgAdmin.organization.timezone", max: 64 },
  { field: "label_phone", key: "orgAdmin.organization.phone", max: 40 },
  { field: "support_contact", key: "orgAdmin.organization.support", max: 200 },
  // Typed numbers the phone dials (issue 327); the backend validates E.164.
  {
    field: "work_phone",
    key: "orgAdmin.organization.workPhone",
    max: 16,
    hint: "orgAdmin.organization.phoneFormat",
  },
  {
    field: "emergency_phone",
    key: "orgAdmin.organization.emergencyPhone",
    max: 16,
    hint: "orgAdmin.organization.phoneFormat",
  },
];
export function OrganizationTextFields({ controller }: { controller: OrganizationFormController }) {
  const { t } = useTranslation();
  const fieldError = (field: Field) => {
    const code = controller.writer.fields?.[field]?.[0]?.code;
    return code === undefined ? undefined : t(adminFieldErrorKey(code));
  };
  return (
    <>
      {FIELDS.map(({ field, key, max, isReadOnly, hint }) => (
        <TextField
          key={field}
          id={`organization-${field}`}
          label={t(key)}
          hint={
            isReadOnly ? t("orgAdmin.organization.countryReadOnly") : hint ? t(hint) : undefined
          }
          error={fieldError(field)}
          value={controller.settings[field]}
          required={field === "name" || field === "timezone"}
          maxLength={max}
          readOnly={isReadOnly}
          onChange={(event) => {
            controller.change(field, event.target.value);
          }}
        />
      ))}
    </>
  );
}
