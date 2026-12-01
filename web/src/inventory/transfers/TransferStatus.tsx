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
  if (lifecycle && lifecycle !== "active")
    return <StatusPill tone="warning">{t(lifecycleKey)}</StatusPill>;
  return <StatusPill tone={tone}>{t(`transfers.state.${state}`)}</StatusPill>;
}
