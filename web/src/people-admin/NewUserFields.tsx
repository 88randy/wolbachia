import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { centersOptions } from "../centers/centers-query";
import { FieldGrid } from "../components/kit/FieldGrid";
import { FormSection } from "../components/kit/FormSection";
import { TextField } from "../forms/TextField";
import { useSessionIdentity } from "../session/use-session-identity";
import { NewUserScope } from "./NewUserScope";
import { PickerSelect } from "./PickerSelect";
import type { NewUserForm } from "./use-new-user-form";
import { profilesOptions } from "./users-query";

type TextKey = "displayName" | "username" | "email";

const TEXT_FIELDS: readonly {
  key: TextKey;
  suffix: string;
  label: "users.new.name" | "users.new.username" | "users.new.email";
  maxLength: number;
}[] = [
  { key: "displayName", suffix: "name", label: "users.new.name", maxLength: 150 },
  { key: "username", suffix: "username", label: "users.new.username", maxLength: 150 },
  { key: "email", suffix: "email", label: "users.new.email", maxLength: 254 },
];

function DataSection({ form, base }: { form: NewUserForm; base: string }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("users.new.sectionData")}>
      <FieldGrid>
        {TEXT_FIELDS.map((field) => (
          <div
            key={field.key}
            className={field.key === "displayName" ? "col-span-full" : undefined}
          >
            <TextField
              id={`${base}-${field.suffix}`}
              label={t(field.label)}
              type={field.key === "email" ? "email" : "text"}
              value={form.values[field.key]}
              required={field.key !== "email"}
              maxLength={field.maxLength}
              autoComplete={field.key === "username" ? "off" : undefined}
              onChange={(event) => {
                form.change({ [field.key]: event.target.value });
              }}
            />
          </div>
        ))}
      </FieldGrid>
    </FormSection>
  );
}

function useAccessChoices() {
  const { i18n } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const centers = useQuery(centersOptions(client, identity)).data ?? [];
  const profiles = (useQuery(profilesOptions(client, identity)).data ?? [])
    .filter((item) => item.is_active)
    .map((item) => ({
      value: item.id,
      label: i18n.language === "en" ? item.label_en : item.label_es,
    }));
  return { centers, profiles };
}

type Choices = ReturnType<typeof useAccessChoices>;

function AccessPickers(props: { form: NewUserForm; base: string; choices: Choices }) {
  const { t } = useTranslation();
  const { form, base, choices } = props;
  return (
    <FieldGrid>
      <PickerSelect
        id={`${base}-center`}
        label={t("users.new.center")}
        placeholder={t("users.new.centerPlaceholder")}
        value={form.values.centerId}
        options={choices.centers.map((center) => ({ value: center.id, label: center.name }))}
        onChange={(centerId) => {
          form.change({ centerId });
        }}
      />
      <PickerSelect
        id={`${base}-profile`}
        label={t("users.new.profile")}
        placeholder={t("users.new.profilePlaceholder")}
        value={form.values.profileId}
        options={choices.profiles}
        onChange={(profileId) => {
          form.change({ profileId });
        }}
      />
    </FieldGrid>
  );
}

function AccessSection({ form, base }: { form: NewUserForm; base: string }) {
  const { t } = useTranslation();
  const choices = useAccessChoices();
  return (
    <FormSection title={t("users.new.sectionAccess")}>
      <div className="flex flex-col gap-5">
        <AccessPickers form={form} base={base} choices={choices} />
        <NewUserScope form={form} centers={choices.centers} />
      </div>
    </FormSection>
  );
}

/** Identity, center, profile and center scope of a new person. */
export function NewUserFields({ form }: { form: NewUserForm }) {
  const base = useId();
  return (
    <>
      <DataSection form={form} base={base} />
      <AccessSection form={form} base={base} />
    </>
  );
}
