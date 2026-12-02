import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";
import { InfoHint } from "../ui/InfoHint";
import { ReceptionSummaryCount } from "./ReceptionSummaryCount";
import type { TableState } from "../data-table/table-types";

/** The list's saved views with their counts; what the totals mean is said once, in the (i). */
export function ReceptionSummary({ state }: { state: TableState }) {
  const { t } = useTranslation();
  const can = useCan();
  return (
    <section
      aria-label={t("labReception.summary.hint")}
      className="flex flex-wrap items-center gap-2"
    >
      <ReceptionSummaryCount state={state} kind="received" />
      {can("reading.read") && <ReceptionSummaryCount state={state} kind="expected" />}
      <InfoHint text={t("labReception.summary.hint")} />
    </section>
  );
}
