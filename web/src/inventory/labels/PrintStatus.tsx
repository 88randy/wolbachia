import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import type { LotLabelPrint } from "./use-lot-label-print";

/** The result of the last server print, in a live region (a screen reader hears it). */
export function PrintStatus({ state }: { state: LotLabelPrint["state"] }) {
  const { t } = useTranslation();
  if (state.status === "busy")
    return (
      <p role="status" className="m-0 text-label text-ink-2">
        {t("labelFlow.print.busy")}
      </p>
    );
  if (state.status === "done")
    return (
      <InlineNotice tone="success">
        <p role="status">{t("labelFlow.print.done", { code: state.codes.join(", ") })}</p>
      </InlineNotice>
    );
  if (state.status !== "failed") return null;
  return (
    <InlineNotice tone="critical">
      <p role="alert">
        {t(state.isReasonMissing ? "labelFlow.reprint.reasonRequired" : "labelFlow.print.failed")}
      </p>
    </InlineNotice>
  );
}
