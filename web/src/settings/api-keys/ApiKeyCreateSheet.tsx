import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { TextField } from "../../forms/TextField";
import { useChangedFrom } from "../../forms/use-changed-from";
import { CenterQuadrantFields } from "../../regulatory/CenterQuadrantFields";
import { DateRangeField } from "../../regulatory/toolbar/DateRangeField";
import { Button } from "../../ui/Button";
import { API_KEY_ENDPOINTS } from "./api-keys-queries";
import type { CreatedKey } from "./ApiKeySecretDialog";
import { useApiKeyForm } from "./use-api-key-form";
import type { ApiKeyForm } from "./use-api-key-form";

function ZoneFields({ form }: { form: ApiKeyForm }) {
  const { t } = useTranslation();
  return (
    <CenterQuadrantFields
      scope={form.scope}
      center={form.draft.center}
      quadrant={form.draft.quadrant}
      onChange={form.patch}
      labels={{
        center: t("apiKeys.form.center"),
        centerPlaceholder: t("apiKeys.form.centerPlaceholder"),
        quadrant: t("apiKeys.form.quadrant"),
        quadrantPlaceholder: t("apiKeys.form.quadrantPlaceholder"),
      }}
    />
  );
}

function WhoSection({ form }: { form: ApiKeyForm }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("apiKeys.form.who")}>
      <FieldGrid>
        <div className="col-span-full">
          <TextField
            id="api-key-institution"
            label={t("apiKeys.form.institution")}
            value={form.draft.institution}
            maxLength={200}
            required
            onChange={(event) => {
              form.patch({ institution: event.target.value });
            }}
          />
        </div>
        <ZoneFields form={form} />
      </FieldGrid>
    </FormSection>
  );
}

function EndpointChoices({ form }: { form: ApiKeyForm }) {
  const { t } = useTranslation();
  return (
    <fieldset className="col-span-full m-0 flex min-w-0 flex-col items-start gap-2 border-0 p-0">
      <legend className="mb-1 p-0 text-label font-semibold text-ink-2">
        {t("apiKeys.form.endpoints")}
      </legend>
      {API_KEY_ENDPOINTS.map((code) => (
        <label key={code} className="flex items-center gap-2 text-label font-medium text-ink">
          <input
            type="checkbox"
            checked={form.draft.endpoints.includes(code)}
            onChange={() => {
              form.toggle(code);
            }}
          />
          {t(`apiKeys.endpoint.${code}`)}
        </label>
      ))}
    </fieldset>
  );
}

function AccessSection({ form }: { form: ApiKeyForm }) {
  const { t } = useTranslation();
  const { draft, patch } = form;
  return (
    <FormSection title={t("apiKeys.form.access")}>
      <FieldGrid>
        <div className="col-span-full">
          <DateRangeField
            label={t("apiKeys.form.validity")}
            from={draft.from}
            to={draft.to}
            onChange={patch}
          />
        </div>
        <TextField
          id="api-key-limit"
          label={t("apiKeys.form.limit")}
          value={draft.limit}
          inputMode="numeric"
          maxLength={7}
          required
          onChange={(event) => {
            patch({ limit: event.target.value.replace(/\D/g, "") });
          }}
        />
        <EndpointChoices form={form} />
      </FieldGrid>
    </FormSection>
  );
}

/** W66 "Nueva llave" in the list's side panel. The secret goes to `onCreated`, never to a cache. */
export function ApiKeyCreateSheet({ onCreated }: { onCreated: (created: CreatedKey) => void }) {
  const { t } = useTranslation();
  const form = useApiKeyForm(onCreated);
  const isDirty = useChangedFrom(form.draft);
  return (
    <SheetForm
      trigger={<Button leadingIcon={<Plus aria-hidden="true" />}>{t("apiKeys.new")}</Button>}
      title={t("apiKeys.new")}
      description={t("apiKeys.newDescription")}
      submitLabel={t("apiKeys.form.submit")}
      canSubmit={form.canSubmit}
      blockedReason={t("apiKeys.form.incomplete")}
      isBusy={form.mutation.isPending}
      failure={form.mutation.isError ? t("regulatory.common.failed") : undefined}
      isDirty={isDirty}
      onReset={() => {
        form.reset();
        form.mutation.reset();
      }}
      onSubmit={(close) => {
        form.mutation.mutate(undefined, { onSuccess: close });
      }}
    >
      <WhoSection form={form} />
      <AccessSection form={form} />
    </SheetForm>
  );
}
