import { useTranslation } from "react-i18next";
import { FieldGrid } from "../components/kit/FieldGrid";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSheetCancel, useFormSheetDirty } from "../components/kit/FormSheet";
import { useChangedFrom } from "../forms/use-changed-from";
import { FormSection } from "../components/kit/FormSection";
import { TextField } from "../forms/TextField";
import { Button } from "../ui/Button";
import { DateField } from "../ui/DateField";
import { InlineNotice } from "../ui/InlineNotice";
import { SelectMenu } from "../ui/SelectMenu";
import { BlockPicker } from "./BlockPicker";
import { interventionFailure, useInterventionForm } from "./use-intervention-form";
import type { InterventionForm as Form, InterventionValues } from "./use-intervention-form";

type TextKey = "other" | "product" | "source";

function useMissing(form: Form) {
  const { t } = useTranslation();
  return (field: keyof InterventionValues) =>
    form.isTried && form.values[field].trim() === ""
      ? t("scheduling.intervention.required")
      : undefined;
}

function TextInput({ form, field, label }: { form: Form; field: TextKey; label: string }) {
  const missing = useMissing(form);
  return (
    <TextField
      id={`intervention-${field}`}
      label={label}
      value={form.values[field]}
      maxLength={200}
      error={missing(field)}
      onChange={(event) => {
        form.set(field, event.target.value);
      }}
    />
  );
}

function TypeSelect({ form }: { form: Form }) {
  const { t } = useTranslation();
  const error = useMissing(form)("type");
  return (
    <div className="col-span-full flex flex-col gap-1.5">
      <label htmlFor="intervention-type" className="text-label font-semibold text-ink">
        {t("scheduling.intervention.type")}
      </label>
      <SelectMenu
        id="intervention-type"
        value={form.values.type}
        onValueChange={(value) => {
          form.set("type", value);
        }}
        placeholder={t("scheduling.intervention.typePlaceholder")}
        invalid={error !== undefined}
        options={form.types.map((item) => ({ value: item.id, label: item.label_es }))}
      />
      {error && <p className="m-0 text-caption text-critical-fg">{error}</p>}
    </div>
  );
}

function WhatSection({ form }: { form: Form }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("scheduling.intervention.sectionWhat")}>
      <FieldGrid>
        <TypeSelect form={form} />
        {form.isOther && (
          <TextInput form={form} field="other" label={t("scheduling.intervention.other")} />
        )}
        <TextInput form={form} field="product" label={t("scheduling.intervention.product")} />
      </FieldGrid>
    </FormSection>
  );
}

function WhoSection({ form }: { form: Form }) {
  const { t } = useTranslation();
  const missing = useMissing(form);
  const rangeError = form.isBadRange ? t("scheduling.intervention.badRange") : undefined;
  const date = (field: "from" | "to") => ({
    id: `intervention-${field}`,
    label: t(`scheduling.intervention.${field}`),
    value: form.values[field],
    onChange: (value: string) => {
      form.set(field, value);
    },
  });
  return (
    <FormSection title={t("scheduling.intervention.sectionWho")}>
      <FieldGrid>
        <div className="col-span-full">
          <TextInput form={form} field="source" label={t("scheduling.intervention.institution")} />
        </div>
        <DateField {...date("from")} error={missing("from")} />
        <DateField {...date("to")} error={missing("to") ?? rangeError} />
      </FieldGrid>
    </FormSection>
  );
}

function WhereSection({ form }: { form: Form }) {
  const { t } = useTranslation();
  const needBlocks = form.isTried && form.blocks.length === 0;
  return (
    <FormSection title={t("scheduling.intervention.sectionWhere")}>
      <BlockPicker
        selected={form.blocks}
        onChange={form.setBlocks}
        {...(needBlocks ? { error: t("scheduling.intervention.needBlocks") } : {})}
      />
    </FormSection>
  );
}

/** The W32 create form (in the list's side panel). Wrong records are corrected by a new one. */
export function InterventionForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const form = useInterventionForm(onDone);
  useFormSheetDirty(useChangedFrom({ values: form.values, blocks: form.blocks }));
  const failure = form.create.isError && (
    <InlineNotice tone="critical">{t(interventionFailure(form.create.error))}</InlineNotice>
  );
  const footer = (
    <FormFooter>
      <FormSheetCancel />
      <Button type="submit" loading={form.create.isPending}>
        {t("common.actions.save")}
      </Button>
    </FormFooter>
  );
  return (
    <FormLayout
      label={t("scheduling.intervention.new")}
      surface="plain"
      onSubmit={form.submit}
      notices={failure}
      footer={footer}
    >
      <WhatSection form={form} />
      <WhoSection form={form} />
      <WhereSection form={form} />
    </FormLayout>
  );
}
