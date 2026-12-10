import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { TextField } from "../../forms/TextField";
import { useChangedFrom } from "../../forms/use-changed-from";
import { Button } from "../../ui/Button";
import { CenterQuadrantFields } from "../CenterQuadrantFields";
import { DateRangeField } from "../toolbar/DateRangeField";
import { useNationalIdType } from "../../people-admin/national-id";
import { FIELD_KEYS } from "./use-transfer-columns";
import { useTransferForm } from "./use-transfer-form";
import type { TransferForm } from "./use-transfer-form";

function ZoneFields({ form }: { form: TransferForm }) {
  const { t } = useTranslation();
  return (
    <CenterQuadrantFields
      scope={form.scope}
      center={form.draft.center}
      quadrant={form.draft.quadrant}
      onChange={form.patch}
      labels={{
        center: t("regulatory.transfers.form.center"),
        centerPlaceholder: t("regulatory.transfers.form.centerPlaceholder"),
        quadrant: t("regulatory.transfers.form.quadrant"),
        quadrantPlaceholder: t("regulatory.transfers.form.quadrantPlaceholder"),
      }}
    />
  );
}

function ReferenceField({ form }: { form: TransferForm }) {
  const { t } = useTranslation();
  return (
    <div className="col-span-full">
      <TextField
        id="transfer-reference"
        label={t("regulatory.transfers.form.reference")}
        hint={t("regulatory.transfers.form.referenceHint")}
        value={form.draft.reference}
        maxLength={1000}
        required
        onChange={(event) => {
          form.patch({ reference: event.target.value });
        }}
      />
    </div>
  );
}

function RecipientSection({ form }: { form: TransferForm }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("regulatory.transfers.formRecipient")}>
      <FieldGrid>
        <div className="col-span-full">
          <TextField
            id="transfer-institution"
            label={t("regulatory.transfers.form.institution")}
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

function TermsSection({ form }: { form: TransferForm }) {
  const { t } = useTranslation();
  const field = FIELD_KEYS[useNationalIdType() === "MX-RFC" ? "rfc" : "national_id"];
  return (
    <FormSection
      title={t("regulatory.transfers.formTerms")}
      description={`${t("regulatory.transfers.form.fields")}: ${t(field)}`}
    >
      <FieldGrid>
        <div className="col-span-full">
          <DateRangeField
            label={t("regulatory.transfers.form.validity")}
            from={form.draft.from}
            to={form.draft.to}
            onChange={form.patch}
          />
        </div>
        <ReferenceField form={form} />
      </FieldGrid>
    </FormSection>
  );
}

/** W59 "Nueva autorización" in the list's side panel. Only the national ID (RFC in Mexico) can be authorized. */
export function TransferCreateSheet() {
  const { t } = useTranslation();
  const form = useTransferForm();
  const isDirty = useChangedFrom(form.draft);
  return (
    <SheetForm
      trigger={
        <Button leadingIcon={<Plus aria-hidden="true" />}>{t("regulatory.transfers.new")}</Button>
      }
      title={t("regulatory.transfers.new")}
      description={t("regulatory.transfers.newDescription")}
      submitLabel={t("regulatory.transfers.form.submit")}
      canSubmit={form.canSubmit}
      blockedReason={t("regulatory.transfers.formIncomplete")}
      isBusy={form.action.isBusy}
      failure={form.action.hasFailed ? t("regulatory.common.failed") : undefined}
      isDirty={isDirty}
      onReset={form.reset}
      onSubmit={(close) => {
        form.action.submit(null, close);
      }}
    >
      <RecipientSection form={form} />
      <TermsSection form={form} />
    </SheetForm>
  );
}
