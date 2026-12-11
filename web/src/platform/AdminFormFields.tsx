import { useTranslation } from "react-i18next";
import { TextField } from "../forms/TextField";
import { ChoiceCards } from "./ChoiceCards";
import type { AddAdminForm } from "./use-add-admin-form";

function NameFields({ form, set }: Pick<AddAdminForm, "form" | "set">) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        id="add-admin-first"
        label={t("platform.field.firstName")}
        value={form.firstName}
        maxLength={150}
        autoComplete="off"
        onChange={(event) => {
          set({ firstName: event.target.value });
        }}
      />
      <TextField
        id="add-admin-last"
        label={t("platform.field.lastName")}
        value={form.lastName}
        maxLength={150}
        autoComplete="off"
        onChange={(event) => {
          set({ lastName: event.target.value });
        }}
      />
    </>
  );
}

function AccountFields({ form, set, isTaken }: Pick<AddAdminForm, "form" | "set" | "isTaken">) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        id="add-admin-username"
        label={t("platform.field.username")}
        value={form.username}
        maxLength={150}
        autoComplete="off"
        autoCapitalize="none"
        error={isTaken ? t("platform.field.usernameTaken") : undefined}
        onChange={(event) => {
          set({ username: event.target.value.trim() });
        }}
      />
      <TextField
        id="add-admin-email"
        type="email"
        label={t("platform.field.email")}
        value={form.email}
        maxLength={254}
        autoComplete="off"
        onChange={(event) => {
          set({ email: event.target.value.trim() });
        }}
      />
    </>
  );
}

/** Name, account and how the first credentials are delivered. */
export function AdminFormFields({ model }: { model: AddAdminForm }) {
  const { t } = useTranslation();
  const { form, set } = model;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <NameFields form={form} set={set} />
        <AccountFields form={form} set={set} isTaken={model.isTaken} />
      </div>
      <ChoiceCards
        name="add-admin-delivery"
        legend={t("platform.field.delivery")}
        value={form.delivery}
        options={[
          { value: "password", label: t("platform.field.deliveryPassword") },
          { value: "invite", label: t("platform.field.deliveryInvite") },
        ]}
        onChange={(delivery) => {
          set({ delivery });
        }}
      />
    </>
  );
}
