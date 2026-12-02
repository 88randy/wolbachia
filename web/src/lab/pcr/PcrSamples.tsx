import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { useLanguage } from "../../i18n/use-language";
import { EmptyValue } from "../../ui/EmptyValue";
import { SampleOrigin } from "../trace/SampleOrigin";
import { pcrOriginLabel } from "../trace/sample-origin";
import type { PcrDetail, PcrSample } from "./pcr-api";
import { PcrResultCell } from "./PcrResultCell";
import { PcrSupersededResults } from "./PcrSupersededResults";
import { targetKey } from "./pcr-status";

type PcrResult = Schemas["PcrResult"];
type Translate = (key: MessageKey, params?: Record<string, unknown>) => string;

interface SampleColumnsInput {
  t: Translate;
  language: string;
}

function sampleColumns({ t, language }: SampleColumnsInput): CardTableColumn<PcrSample>[] {
  return [
    { id: "code", header: t("pcr.col.code"), fit: "nowrap", cell: (row) => row.code },
    {
      id: "origin",
      header: t("pcr.col.origin"),
      cell: (row) => (
        <SampleOrigin bagCode={row.bag_code} otherOrigin={pcrOriginLabel(row, language)} />
      ),
    },
    {
      id: "quadrant",
      header: t("pcr.col.quadrant"),
      fit: "nowrap",
      cell: (row) => row.quadrant_code ?? <EmptyValue />,
    },
    {
      id: "week",
      header: t("pcr.col.week"),
      fit: "nowrap",
      priority: "low",
      cell: (row) => row.epi_week ?? <EmptyValue />,
    },
  ];
}

function currentResults(batch: PcrDetail) {
  return new Map(
    batch.results
      .filter((row) => row.current)
      .map((row) => [`${row.sample_id}:${row.target}`, row]),
  );
}

function targetColumns(
  batch: PcrDetail,
  t: Translate,
  onVoid: ((resultId: string) => void) | undefined,
): CardTableColumn<PcrSample>[] {
  const current: Map<string, PcrResult> = currentResults(batch);
  return batch.targets.map((target) => ({
    id: target,
    header: t(targetKey(target)),
    fit: "nowrap",
    cell: (row) => (
      <PcrResultCell target={target} result={current.get(`${row.id}:${target}`)} onVoid={onVoid} />
    ),
  }));
}

/** The samples of the test with each target's current result; replaced and voided ones below. */
export function PcrSamples({ batch, onVoid }: { batch: PcrDetail; onVoid?: (id: string) => void }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  return (
    <Section
      title={t("pcr.detail.samples", { count: batch.samples.length })}
      description={batch.results.length === 0 ? t("pcr.detail.noResults") : undefined}
      inset="flush"
    >
      <CardTable
        label={t("pcr.detail.samples", { count: batch.samples.length })}
        columns={[...sampleColumns({ t, language }), ...targetColumns(batch, t, onVoid)]}
        rows={batch.samples}
        rowKey={(row) => row.id}
      />
      <PcrSupersededResults results={batch.results.filter((row) => !row.current)} />
    </Section>
  );
}
