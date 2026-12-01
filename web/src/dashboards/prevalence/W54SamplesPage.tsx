import { useTranslation } from "react-i18next";
import { LabListScreen } from "../../lab/LabListScreen";
import type { SampleRow } from "../../lab/lab-lists";
import { useSampleColumns } from "../../lab/use-lab-list-columns";
import { useSampleDetail } from "../../lab/use-lab-details";
import { useLabScope } from "../../lab/use-lab-scope";
import { W54SampleCode } from "./W54SampleCode";
import { EmptyState } from "../../ui/EmptyState";
import {
  hasPeriod,
  PREVALENCE_SAMPLES_TABLE,
  prevalenceSamplesOptions,
} from "./prevalence-samples-query";

/** W54 drill-down: the API's exact sample cohort, independently authorized and server paged. */
export function W54SamplesPage() {
  const { t } = useTranslation();
  const { key } = useLabScope();
  const columns = useSampleColumns().map((column) =>
    column.id === "code"
      ? {
          ...column,
          cell: (sample: SampleRow) => <W54SampleCode sample={sample} />,
        }
      : column,
  );
  return (
    <LabListScreen
      key={key}
      titleKey="analytics.w54.samplesTitle"
      descriptionKey="analytics.w54.samplesDescription"
      table={PREVALENCE_SAMPLES_TABLE}
      options={prevalenceSamplesOptions}
      columns={columns}
      getRowId={(row) => row.id}
      detailOf={useSampleDetail()}
      gate={(state) =>
        hasPeriod(state) ? undefined : (
          <EmptyState kind="noData" message={t("analytics.w54.choosePeriod")} />
        )
      }
    />
  );
}
