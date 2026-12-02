import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { FormSection } from "../../components/kit/FormSection";
import { useFormatDate } from "../../format/use-formatters";
import { useLanguage } from "../../i18n/use-language";
import { Button } from "../../ui/Button";
import { EmptyValue } from "../../ui/EmptyValue";
import { SampleOrigin } from "../trace/SampleOrigin";
import { pcrOriginLabel } from "../trace/sample-origin";
import type { PcrSample } from "./pcr-api";
import { PcrSampleFilters } from "./PcrSampleFilters";
import type { PcrWizard } from "./use-pcr-wizard";
import { useSampleChoice } from "./use-sample-choice";
import type { SampleChoice } from "./use-sample-choice";

type Translate = (key: MessageKey) => string;

function pickColumn(choice: SampleChoice, t: Translate): CardTableColumn<PcrSample> {
  return {
    id: "pick",
    header: (
      <Checkbox
        aria-label={t("pcr.wizard.selectPage")}
        checked={choice.allOn}
        onCheckedChange={(checked) => {
          choice.togglePage(checked === true);
        }}
      />
    ),
    cell: (row) => (
      <Checkbox
        aria-label={row.code}
        checked={choice.selected.has(row.id)}
        onCheckedChange={() => {
          choice.toggle(row);
        }}
      />
    ),
  };
}

function useSampleColumns(choice: SampleChoice): CardTableColumn<PcrSample>[] {
  const { t } = useTranslation();
  const { language } = useLanguage();
  return [
    pickColumn(choice, t),
    { id: "code", header: t("pcr.col.code"), fit: "nowrap", cell: (row) => row.code },
    {
      id: "origin",
      header: t("pcr.col.origin"),
      cell: (row) => (
        <SampleOrigin bagCode={row.bag_code} otherOrigin={pcrOriginLabel(row, language)} />
      ),
    },
    ...usePlaceColumns(),
  ];
}

function usePlaceColumns(): CardTableColumn<PcrSample>[] {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  return [
    {
      id: "quadrant",
      header: t("pcr.col.quadrant"),
      cell: (row) => row.quadrant_code ?? <EmptyValue />,
    },
    { id: "center", header: t("pcr.col.center"), priority: "low", cell: (row) => row.center_name },
    {
      id: "week",
      header: t("pcr.col.week"),
      fit: "nowrap",
      cell: (row) => row.epi_week ?? <EmptyValue />,
    },
    {
      id: "collected",
      header: t("pcr.col.collected"),
      fit: "nowrap",
      priority: "low",
      cell: (row) => formatDate(row.collected_at),
    },
  ];
}

function SelectionLine({ choice }: { choice: SampleChoice }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="m-0 text-label font-semibold text-ink" aria-live="polite">
        {t("pcr.wizard.selected", { count: choice.selected.size })}
      </p>
      {choice.selected.size > 0 && (
        <Button variant="ghost" size="sm" onClick={choice.clear}>
          {t("pcr.wizard.clearSelection")}
        </Button>
      )}
    </div>
  );
}

/** Step 2: pick the samples (the choice survives filter changes and Back). */
export function PcrSampleStep({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  const choice = useSampleChoice(wizard);
  const columns = useSampleColumns(choice);
  const isEmpty = choice.visible.length === 0 && !choice.isFetching;
  return (
    <FormSection title={t("pcr.wizard.step2")} description={t("pcr.wizard.step2Hint")}>
      <div className="flex min-w-0 flex-col gap-4">
        <PcrSampleFilters choice={choice} />
        <SelectionLine choice={choice} />
        <div className="overflow-hidden rounded-xl border border-line">
          <CardTable
            label={t("pcr.wizard.step2")}
            columns={columns}
            rows={choice.visible}
            rowKey={(row) => row.id}
          />
          {isEmpty && (
            <p className="m-0 px-3 py-6 text-center text-label text-ink-2">
              {t("pcr.wizard.noSamples")}
            </p>
          )}
        </div>
      </div>
    </FormSection>
  );
}
