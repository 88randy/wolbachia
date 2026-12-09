import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import type { useTransferReception } from "./use-transfer-reception";

/** Scan the right label (the next scan replaces the unknown one), or cancel while waiting for it. */
export function ReceptionUnknownCorrect(props: {
  scanId: string;
  model: ReturnType<typeof useTransferReception>;
  isBlocked: boolean;
}) {
  const { t } = useTranslation();
  const { model, scanId } = props;
  const isCorrecting = model.draft.correcting === scanId;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="secondary"
        disabled={!isCorrecting && props.isBlocked}
        onClick={() => {
          model.correctUnknown(isCorrecting ? "" : scanId);
          if (!isCorrecting) model.scanner.current?.focus();
        }}
      >
        {t(isCorrecting ? "transfers.unknown.cancel" : "transfers.unknown.correct")}
      </Button>
      {isCorrecting && (
        <p role="status" className="m-0 text-label text-ink-2">
          {t("transfers.unknown.correcting")}
        </p>
      )}
    </div>
  );
}
