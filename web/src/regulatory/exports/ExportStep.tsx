import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { FormSection } from "../../components/kit/FormSection";
import { TextField } from "../../forms/TextField";
import { DateRangeField } from "../toolbar/DateRangeField";
import { ExportChoice } from "./ExportChoice";
import type { Dataset, FileFormat } from "./use-official-export";
import type { ExportWizard } from "./use-export-wizard";

const DATASETS: readonly Dataset[] = ["releases", "readings", "lab_results"];
const FORMATS: readonly FileFormat[] = ["csv", "xlsx"];

function DatasetStep({ wizard }: { wizard: ExportWizard }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("regulatory.exports.dataset")}>
      <ExportChoice
        legend={t("regulatory.exports.dataset")}
        value={wizard.dataset}
        options={DATASETS.map((value) => ({
          value,
          label: t(`regulatory.exports.dataset.${value}`),
        }))}
        onChange={wizard.setDataset}
      />
    </FormSection>
  );
}

function PeriodStep({ wizard }: { wizard: ExportWizard }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("regulatory.exports.dates")}>
      <FieldGrid>
        <DateRangeField
          label={t("regulatory.exports.dates")}
          from={wizard.range.from}
          to={wizard.range.to}
          onChange={wizard.setRange}
        />
        <ExportChoice
          legend={t("regulatory.exports.format")}
          value={wizard.format}
          options={FORMATS.map((value) => ({
            value,
            label: t(`regulatory.exports.format.${value}`),
          }))}
          onChange={wizard.setFormat}
        />
      </FieldGrid>
    </FormSection>
  );
}

function RecipientStep({ wizard }: { wizard: ExportWizard }) {
  const { t } = useTranslation();
  return (
    <FormSection
      title={t("regulatory.exports.recipient")}
      description={t("regulatory.exports.rfcTip")}
    >
      <TextField
        id="export-recipient"
        label={t("regulatory.exports.recipient")}
        hint={t("regulatory.exports.recipientHint")}
        value={wizard.recipient}
        maxLength={200}
        onChange={(event) => {
          wizard.setRecipient(event.target.value);
        }}
      />
    </FormSection>
  );
}

/** The section of the current W57 step. */
export function ExportStep({ wizard }: { wizard: ExportWizard }) {
  if (wizard.step === 1) return <DatasetStep wizard={wizard} />;
  if (wizard.step === 2) return <PeriodStep wizard={wizard} />;
  return <RecipientStep wizard={wizard} />;
}
