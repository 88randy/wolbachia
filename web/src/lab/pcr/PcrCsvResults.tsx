import { Download, FileSpreadsheet, Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { Button } from "../../ui/Button";
import { buttonVariants } from "../../ui/button-variants";
import { InlineNotice } from "../../ui/InlineNotice";
import type { PcrDetail, PcrResultRow } from "./pcr-api";
import { PcrCsvPreview } from "./PcrCsvPreview";
import { useCsvResults } from "./use-csv-results";
import type { CsvResults } from "./use-csv-results";
import { usePcrDownload } from "./use-pcr-command";

interface ResultsFormProps {
  batch: PcrDetail;
  isSaving: boolean;
  onApply: (rows: PcrResultRow[]) => void;
}

function TemplateButton({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  const download = usePcrDownload();
  return (
    <Button
      variant="secondary"
      leadingIcon={<Download aria-hidden="true" />}
      onClick={() => {
        void download({ kind: "template", id: batch.id }, `${batch.code}-resultados.csv`);
      }}
    >
      {t("pcr.results.template")}
    </Button>
  );
}

function FileChoice({ batch, csv }: { batch: PcrDetail; csv: CsvResults }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <TemplateButton batch={batch} />
      <label
        className={cn(
          buttonVariants({ variant: "secondary" }),
          "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action",
        )}
      >
        <FileSpreadsheet aria-hidden="true" className="size-4" />
        {t("pcr.results.chooseFile")}
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) csv.read(file);
          }}
        />
      </label>
    </div>
  );
}

function CsvStatus({ csv }: { csv: CsvResults }) {
  const { t } = useTranslation();
  if (!csv.preview) return <>{t("pcr.results.nothing")}</>;
  if (csv.hasErrors) return <>{t("pcr.results.fixFirst")}</>;
  const { valid_count: valid, error_count: errors } = csv.preview;
  return <span aria-live="polite">{t("pcr.results.previewSummary", { valid, errors })}</span>;
}

function CsvFooter({ csv, isSaving }: { csv: CsvResults; isSaving: boolean }) {
  const { t } = useTranslation();
  return (
    <FormFooter status={<CsvStatus csv={csv} />}>
      <Button
        type="submit"
        leadingIcon={<Save aria-hidden="true" />}
        loading={isSaving || csv.isChecking}
        aria-disabled={!csv.canApply || undefined}
      >
        {t("pcr.results.apply", { count: csv.rows.length })}
      </Button>
    </FormFooter>
  );
}

/** CSV tab: template, file, server preview, then "Aplicar" in the sticky footer. */
export function PcrCsvResults({ batch, isSaving, onApply }: ResultsFormProps) {
  const { t } = useTranslation();
  const csv = useCsvResults(batch);
  return (
    <FormLayout
      label={t("pcr.results.tabCsv")}
      notices={csv.problem && <InlineNotice tone="critical">{csv.problem}</InlineNotice>}
      onSubmit={(event) => {
        event.preventDefault();
        if (csv.canApply) onApply(csv.rows);
      }}
      footer={<CsvFooter csv={csv} isSaving={isSaving} />}
    >
      <FormSection title={t("pcr.results.chooseFile")} description={t("pcr.results.templateHint")}>
        <FileChoice batch={batch} csv={csv} />
      </FormSection>
      {csv.preview && (
        <FormSection title={t("pcr.results.previewTitle")}>
          <PcrCsvPreview preview={csv.preview} />
        </FormSection>
      )}
    </FormLayout>
  );
}
