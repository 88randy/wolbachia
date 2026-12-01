import { useTranslation } from "react-i18next";
import { StatusPill } from "../../ui/StatusPill";
import type { Transfer } from "./transfer-query";
export function TransferStatus({
  state,
  lifecycle,
}: {
  state: Transfer["state"];
  lifecycle?: Transfer["lifecycle"];
}) {
  const { t } = useTranslation();
  const tone = state === "discrepancy" ? "warning" : state === "prepared" ? "neutral" : "success";
  const lifecycleKey =
    lifecycle === "in_review" ? "transfers.lifecycle.inReview" : "transfers.lifecycle.voided";
  return (
    <span className="flex flex-wrap items-center gap-2">
      <StatusPill tone={tone}>{t(`transfers.state.${state}`)}</StatusPill>
      {lifecycle && lifecycle !== "active" && (
        <StatusPill tone="warning">{t(lifecycleKey)}</StatusPill>
      )}
    </span>
  );
}
