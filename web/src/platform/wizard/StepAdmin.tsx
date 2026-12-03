import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { TextField } from "../../forms/TextField";
import { ChoiceCards } from "../ChoiceCards";
import { useStepError } from "./step-props";
import type { StepProps } from "./step-props";

type TextKey = "firstName" | "lastName" | "username" | "email";

interface AdminFieldProps extends StepProps {
  field: TextKey;
  id: string;
  maxLength: number;
  /** Trim while typing (account identifiers never carry spaces). */
  trims?: boolean;
}

function AdminField({ draft, errors, onChange, field, id, maxLength, trims }: AdminFieldProps) {
  const { t } = useTranslation();
  const isAccount = field === "username" || field === "email";
  return (
    <TextField
      id={id}
      type={field === "email" ? "email" : "text"}
      label={t(`platform.field.${field}`)}
      hint={field === "username" ? t("platform.field.usernameHint") : undefined}
      value={draft[field]}
      maxLength={maxLength}
      autoComplete="off"
      autoCapitalize={isAccount ? "none" : undefined}
      spellCheck={isAccount ? false : undefined}
      error={useStepError(errors)(field)}
      onChange={(event) => {
        const value = trims ? event.target.value.trim() : event.target.value;
        onChange({ [field]: value });
      }}
    />
  );
}

function DeliveryChoice({ draft, onChange }: StepProps) {
  const { t } = useTranslation();
  return (
    <ChoiceCards
      name="delivery"
      legend={t("platform.field.delivery")}
      value={draft.delivery}
      options={[
        {
          value: "password",
          label: t("platform.field.deliveryPassword"),
          hint: t("platform.field.deliveryPasswordHint"),
        },
        {
          value: "invite",
          label: t("platform.field.deliveryInvite"),
          hint: t("platform.field.deliveryInviteHint"),
        },
      ]}
      onChange={(delivery) => {
        onChange({ delivery });
      }}
    />
  );
}

/** Step 4: the first administrator and how the access reaches them. */
export function StepAdmin(props: StepProps) {
  return (
    <div className="flex flex-col gap-5">
      <FieldGrid>
        <AdminField {...props} field="firstName" id="admin-first-name" maxLength={150} />
        <AdminField {...props} field="lastName" id="admin-last-name" maxLength={150} />
        <AdminField {...props} field="username" id="admin-username" maxLength={150} trims />
        <AdminField {...props} field="email" id="admin-email" maxLength={254} trims />
      </FieldGrid>
      <DeliveryChoice {...props} />
    </div>
  );
}
