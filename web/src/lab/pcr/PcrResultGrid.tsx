import { Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { Button } from "../../ui/Button";
import { EmptyValue } from "../../ui/EmptyValue";
import { SelectMenu } from "../../ui/SelectMenu";
import type { PcrDetail, PcrResultRow } from "./pcr-api";
import { SEROTYPES } from "./pcr-api";
import { outcomeKey, targetKey } from "./pcr-status";
import { useResultGrid } from "./use-result-grid";
import type { GridLine, ResultGrid } from "./use-result-grid";

const OUTCOMES = ["positive", "negative", "invalid"] as const;

function OutcomeCell({ line, grid }: { line: GridLine; grid: ResultGrid }) {
  const { t } = useTranslation();
  const { existing } = line;
  if (existing && existing.outcome !== "invalid")
    return (
      <span className="text-ink-2">
        {t(outcomeKey(existing.outcome))} · {t("pcr.results.locked")}
      </span>
    );
  return (
    <SelectMenu
      id={`outcome-${line.key}`}
      ariaLabel={`${line.sample.code} ${t(targetKey(line.target))}`}
      value={grid.drafts[line.key]?.outcome ?? ""}
      options={[
        { value: "", label: t("pcr.results.choose") },
        ...OUTCOMES.map((value) => ({ value, label: t(outcomeKey(value)) })),
      ]}
      onValueChange={(outcome) => {
        grid.update(line.key, { outcome });
      }}
    />
  );
}

function SerotypeCell({ line, grid }: { line: GridLine; grid: ResultGrid }) {
  const { t } = useTranslation();
  const draft = grid.drafts[line.key];
  if (line.target !== "dengue" || draft?.outcome !== "positive") return <EmptyValue />;
  return (
    <SelectMenu
      id={`serotype-${line.key}`}
      ariaLabel={`${line.sample.code} ${t("pcr.col.serotype")}`}
      value={draft.serotype}
      options={[
        { value: "", label: t("pcr.results.noSerotype") },
        ...SEROTYPES.map((value) => ({ value, label: value })),
      ]}
      onValueChange={(serotype) => {
        grid.update(line.key, { serotype });
      }}
    />
  );
}

function CtCell({ line, grid }: { line: GridLine; grid: ResultGrid }) {
  const draft = grid.drafts[line.key];
  if (!draft?.outcome || draft.outcome === "invalid") return <EmptyValue />;
  return (
    <input
      aria-label={`${line.sample.code} Ct`}
      inputMode="decimal"
      maxLength={6}
      value={draft.ct}
      className="h-9 w-20 rounded-lg border border-line bg-surface px-2 text-right font-mono text-label tabular-nums"
      onChange={(event) => {
        grid.update(line.key, { ct: event.currentTarget.value });
      }}
    />
  );
}

function useGridColumns(grid: ResultGrid): CardTableColumn<GridLine>[] {
  const { t } = useTranslation();
  return [
    { id: "code", header: t("pcr.col.code"), fit: "nowrap", cell: (line) => line.sample.code },
    { id: "target", header: t("pcr.col.targets"), cell: (line) => t(targetKey(line.target)) },
    {
      id: "outcome",
      header: t("pcr.col.status"),
      cell: (line) => <OutcomeCell line={line} grid={grid} />,
    },
    {
      id: "serotype",
      header: t("pcr.col.serotype"),
      cell: (line) => <SerotypeCell line={line} grid={grid} />,
    },
    { id: "ct", header: t("pcr.col.ct"), cell: (line) => <CtCell line={line} grid={grid} /> },
  ];
}

/** Grid tab: one line per sample and target, typed by hand, saved from the sticky footer. */
export function PcrResultGrid(props: {
  batch: PcrDetail;
  isSaving: boolean;
  onApply: (rows: PcrResultRow[]) => void;
}) {
  const { t } = useTranslation();
  const grid = useResultGrid(props.batch);
  return (
    <FormLayout
      label={t("pcr.results.tabGrid")}
      onSubmit={(event) => {
        event.preventDefault();
        const rows = grid.check();
        if (rows) props.onApply(rows);
      }}
      footer={
        <FormFooter status={grid.problem}>
          <Button type="submit" leadingIcon={<Save aria-hidden="true" />} loading={props.isSaving}>
            {t("pcr.results.applyGrid")}
          </Button>
        </FormFooter>
      }
    >
      <GridSection grid={grid} />
    </FormLayout>
  );
}

function GridSection({ grid }: { grid: ResultGrid }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("pcr.results.tabGrid")}>
      <div className="overflow-hidden rounded-xl border border-line">
        <CardTable
          label={t("pcr.results.tabGrid")}
          columns={useGridColumns(grid)}
          rows={grid.lines}
          rowKey={(line) => line.key}
        />
      </div>
    </FormSection>
  );
}
