import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { InlineNotice } from "../../ui/InlineNotice";
import { TransferSourceVoidReason } from "./TransferSourceVoidReason";
const SOURCE_STATUS_KEYS = {
  accepted: "transfers.source.accepted",
  rejected: "transfers.source.rejected",
  in_review: "transfers.source.inReview",
} as const;

export function TransferSourceLifecycle({
  source,
}: {
  source: Schemas["TransferSourceLifecycle"] | null;
}) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  if (!source) return null;
  return (
    <InlineNotice tone={source.is_voided || !source.is_effective ? "warning" : "info"}>
      <p>
        {t(
          source.is_voided
            ? "transfers.lifecycle.voided"
            : source.is_effective
              ? "transfers.lifecycle.effective"
              : SOURCE_STATUS_KEYS[source.status],
        )}
      </p>
      {source.voided_at && <p>{format(source.voided_at)}</p>}
      <TransferSourceVoidReason source={source} />
      {source.voided_by_label && (
        <p>
          {t("transfers.lifecycle.voidedBy")}: {source.voided_by_label}
        </p>
      )}
    </InlineNotice>
  );
}
