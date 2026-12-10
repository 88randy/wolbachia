import { useTranslation } from "react-i18next";
import { FieldGrid } from "../components/kit/FieldGrid";
import { FilterLookup } from "../data-table/FilterLookup";
import { TextField } from "../forms/TextField";
import { PERSON_LOOKUP } from "../lookups/lookup-sources";
import { ExportChoice } from "../regulatory/exports/ExportChoice";
import { Switch } from "../ui/Switch";
import type { AnnotationExportFormModel } from "./use-annotation-export-form";

const AUTHOR_FILTER = {
  kind: "text",
  key: "author",
  labelKey: "annotationExport.form.author",
  maxLength: 36,
  lookup: PERSON_LOOKUP,
} as const;
const FORMATS = ["coco", "yolo"] as const;
// Public contributions (issue 458) join the dataset only when chosen here; lab stays the default.
const SOURCES = ["lab", "public", "both"] as const;

interface DateInputProps {
  form: AnnotationExportFormModel;
  field: "date_from" | "date_to";
  value: string;
  onChange: (value: string) => void;
}

function DateInput({ form, field, value, onChange }: DateInputProps) {
  const { t } = useTranslation();
  const isFrom = field === "date_from";
  return (
    <TextField
      ref={form.refs[field]}
      id={isFrom ? "annotation-export-from" : "annotation-export-to"}
      name={field}
      type="date"
      autoComplete="off"
      label={t(isFrom ? "annotationExport.form.from" : "annotationExport.form.to")}
      value={value}
      min={isFrom ? undefined : form.values.from || undefined}
      error={form.fieldError(field)}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

function PeriodFields({ form }: { form: AnnotationExportFormModel }) {
  const { values } = form;
  return (
    <>
      <DateInput
        form={form}
        field="date_from"
        value={values.from}
        onChange={(from) => {
          values.setFrom(from);
          form.revalidate(from, values.to);
        }}
      />
      <DateInput
        form={form}
        field="date_to"
        value={values.to}
        onChange={(to) => {
          values.setTo(to);
          form.revalidate(values.from, to);
        }}
      />
    </>
  );
}

function DatasetChoices({ form }: { form: AnnotationExportFormModel }) {
  const { t } = useTranslation();
  const { values } = form;
  return (
    <>
      <ExportChoice
        legend={t("annotationExport.form.format")}
        value={values.format}
        options={FORMATS.map((value) => ({ value, label: t(`annotationExport.format.${value}`) }))}
        onChange={values.setFormat}
      />
      <ExportChoice
        legend={t("annotationExport.form.source")}
        value={values.source}
        options={SOURCES.map((value) => ({ value, label: t(`annotationExport.source.${value}`) }))}
        onChange={values.setSource}
      />
    </>
  );
}

/** Period, author, format, source and the voided toggle of a W72 export job, on one field grid. */
export function AnnotationExportFields({ form }: { form: AnnotationExportFormModel }) {
  const { t } = useTranslation();
  const { values } = form;
  return (
    <FieldGrid>
      <PeriodFields form={form} />
      {form.canPickAuthor ? (
        <FilterLookup filter={AUTHOR_FILTER} value={values.author} onChange={values.setAuthor} />
      ) : (
        <p className="m-0 text-label text-ink-2">{t("annotationExport.form.authorUnavailable")}</p>
      )}
      <DatasetChoices form={form} />

      <div className="col-span-full">
        <Switch
          label={t("annotationExport.form.includeVoided")}
          isOn={values.includeVoided}
          onChange={values.setIncludeVoided}
        />
      </div>
    </FieldGrid>
  );
}
