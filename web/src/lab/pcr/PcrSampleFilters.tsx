import { useTranslation } from "react-i18next";
import { SearchField } from "../../forms/SearchField";
import { LabeledSelect } from "./PcrFields";
import type { SampleChoice } from "./use-sample-choice";

/** Quadrant, week and code search over the eligible samples (the server filters). */
export function PcrSampleFilters({ choice }: { choice: SampleChoice }) {
  const { t } = useTranslation();
  const { filters, facets } = choice;
  const quadrants = (facets?.quadrants ?? []).map((entry) => ({
    value: entry.id,
    label: entry.code,
  }));
  const weeks = (facets?.weeks ?? []).map((entry) => ({ value: entry, label: entry }));
  return (
    <div className="grid min-w-0 items-end gap-3 sm:grid-cols-3">
      <LabeledSelect
        label={t("pcr.wizard.filterQuadrant")}
        value={filters.quadrant}
        onChange={filters.setQuadrant}
        options={[{ value: "", label: t("pcr.wizard.allQuadrants") }, ...quadrants]}
      />
      <LabeledSelect
        label={t("pcr.wizard.filterWeek")}
        value={filters.week}
        onChange={filters.setWeek}
        options={[{ value: "", label: t("pcr.wizard.allWeeks") }, ...weeks]}
      />
      <SampleSearch choice={choice} />
    </div>
  );
}

function SampleSearch({ choice }: { choice: SampleChoice }) {
  const { t } = useTranslation();
  return (
    <SearchField
      id="pcr-sample-search"
      label={t("pcr.wizard.searchSample")}
      value={choice.filters.search}
      maxLength={100}
      onChange={(event) => {
        choice.filters.setSearch(event.currentTarget.value);
      }}
    />
  );
}
