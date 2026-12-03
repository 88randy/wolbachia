import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSection } from "../components/kit/FormSection";
import { FormSheet } from "../components/kit/FormSheet";
import { useChangedFrom } from "../forms/use-changed-from";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import type { LabScope } from "./lab-query";
import { AnnotationExportFields } from "./AnnotationExportFields";
import { useAnnotationExportForm } from "./use-annotation-export-form";
import type { AnnotationExportFormModel } from "./use-annotation-export-form";

function ExportNotices({ form }: { form: AnnotationExportFormModel }) {
  const { t } = useTranslation();
  const failure = form.command.failure;
  return (
    <>
      <InlineNotice>{t("annotationExport.form.photoNotice")}</InlineNotice>
      <InlineNotice>{t("annotationExport.form.disclosureNotice")}</InlineNotice>
      {failure && !failure.field && (
        <InlineNotice tone="critical">{t(failure.key, failure.params)}</InlineNotice>
      )}
    </>
  );
}

function ExportFooter({ form }: { form: AnnotationExportFormModel }) {
  const { t } = useTranslation();
  const status = form.command.status;
  return (
    <FormFooter
      status={
        <span role="status">{status === "queued" ? t("annotationExport.form.queued") : null}</span>
      }
    >
      <Button type="submit" loading={status === "pending"}>
        {t("annotationExport.form.submit")}
      </Button>
    </FormFooter>
  );
}

/** W72 create form in a side panel over the jobs list; no training data is built in the browser. */
export function AnnotationExportForm({ scope }: { scope: LabScope }) {
  const { t } = useTranslation();
  const form = useAnnotationExportForm(scope);
  const title = t("annotationExport.form.title");
  const { from, to, author, includeVoided, format } = form.values;
  const isDirty = useChangedFrom({ from, to, author, includeVoided, format });
  return (
    <FormSheet
      title={title}
      description={t("annotationExport.form.hint")}
      isDirty={isDirty && form.command.status !== "queued"}
      trigger={<Button leadingIcon={<Plus aria-hidden="true" />}>{title}</Button>}
    >
      <FormLayout
        label={title}
        surface="plain"
        onSubmit={form.submit}
        notices={<ExportNotices form={form} />}
        footer={<ExportFooter form={form} />}
      >
        <FormSection title={t("annotationExport.list.filters")}>
          <AnnotationExportFields form={form} />
        </FormSection>
      </FormLayout>
    </FormSheet>
  );
}
