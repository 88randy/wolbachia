import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { InfoHint } from "../ui/InfoHint";
import { ScanField } from "../scan/ScanField";
import type { ReceptionActions } from "./use-reception-command";
import type { useReceptionScanner } from "./use-reception-scanner";

interface ReceptionScanFormProps {
  actions: ReceptionActions;
  scanner: ReturnType<typeof useReceptionScanner>;
}

/**
 * The continuous scan field, sized for the list toolbar row: the label is read by screen readers
 * and shown as the placeholder, the hint sits in the (i), and the queue length follows the button.
 */
export function ReceptionScanForm({ actions, scanner }: ReceptionScanFormProps) {
  const { t } = useTranslation();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        scanner.submit(scanner.code);
      }}
      className="flex min-w-0 flex-wrap items-center gap-2"
    >
      <div className="w-72 max-w-full min-w-0 [&_label]:sr-only">
        <ScanField
          inputRef={scanner.input}
          id="bag-scan"
          expects="bag"
          label={t("labReception.scan.label")}
          placeholder={t("labReception.scan.label")}
          aria-describedby="bag-scan-hint"
          value={scanner.code}
          onChange={scanner.setCode}
          onScan={scanner.submit}
        />
      </div>
      <Button type="submit" aria-disabled={actions.isReviewRequired || !actions.canSubmit}>
        {t("labReception.scan.submit")}
      </Button>
      <ScanHintAndQueue actions={actions} pendingCount={scanner.pendingCount} />
    </form>
  );
}

/** The hint (read with the field, shown in the (i)) and the live queue length. */
function ScanHintAndQueue(props: { actions: ReceptionActions; pendingCount: number }) {
  const { t } = useTranslation();
  return (
    <>
      <span id="bag-scan-hint" className="sr-only">
        {t("labReception.scan.hint")}
      </span>
      <InfoHint text={t("labReception.scan.hint")} />
      <p role="status" className="m-0 font-mono text-caption whitespace-nowrap text-ink-2">
        {props.actions.isBusy && <span>{t("labReception.scan.busy")} · </span>}
        {t("labReception.scan.queued")} · {props.pendingCount}
      </p>
    </>
  );
}
