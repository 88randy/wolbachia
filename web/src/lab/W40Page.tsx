import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useVoidReasonLabel } from "../void/use-void-reason-label";
import { voidInfoOf } from "../void/void-info";
import { LabListScreen } from "./LabListScreen";
import { SampleRowActions } from "./LabRowActions";
import { SAMPLE_TABLE, sampleOptions } from "./lab-lists";
import type { SampleRow } from "./lab-lists";
import { useSampleColumns } from "./use-lab-list-columns";
import { useSampleDetail } from "./use-lab-details";

/** A voided sample keeps its author's name (the API sends it, so no person lookup). */
function useSampleVoidOf() {
  const { t } = useTranslation();
  const formatWhen = useFormatDateTime();
  const reasonLabel = useVoidReasonLabel();
  return (row: SampleRow) =>
    voidInfoOf(
      {
        voided_at: row.voided_at,
        void_reason_code: row.void_reason_code ?? undefined,
        void_reason: row.void_reason ?? undefined,
      },
      () => row.voided_by_name ?? t("ui.states.noValue"),
      { formatWhen, reasonLabel },
    );
}

/** W40 Wolbachia results: receive samples and record attempts; an invalid one is repeated. */
export function W40Page() {
  return (
    <LabListScreen
      titleKey="lab.results.title"
      descriptionKey="lab.results.description"
      table={SAMPLE_TABLE}
      options={sampleOptions}
      columns={useSampleColumns()}
      getRowId={(row) => row.id}
      detail={useSampleDetail()}
      voidOf={useSampleVoidOf()}
      rowActions={(row) => <SampleRowActions sample={row} />}
    />
  );
}
