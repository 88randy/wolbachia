import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { InlineNotice } from "../../../ui/InlineNotice";
import type { Tone } from "../../../ui/tone";
import { preparationLabel } from "./preparation-label";
import type { ScanNotice } from "./use-transfer-scan";

function describe(notice: ScanNotice, t: TFunction): { tone: Tone; text: string } | undefined {
  switch (notice.kind) {
    case "idle":
      return undefined;
    case "added":
      return {
        tone: "success",
        text: t("transfers.new.scanAdded", { item: preparationLabel(notice.choice, t) }),
      };
    case "duplicate":
      return {
        tone: "info",
        text: t("transfers.new.scanDuplicate", { item: preparationLabel(notice.choice, t) }),
      };
    case "blocked":
      return {
        tone: "critical",
        text: t("transfers.new.scanBlocked", { item: preparationLabel(notice.choice, t) }),
      };
    case "unknown":
      return { tone: "warning", text: t("transfers.new.scanUnknown", { code: notice.code }) };
    case "ambiguous":
      return { tone: "info", text: t("transfers.new.scanAmbiguous", { code: notice.code }) };
    case "failed":
      return { tone: "warning", text: t(notice.key) };
  }
}

/** One polite live region: every scan result is announced, and it is always in the page. */
export function PreparationScanNotice(props: { notice: ScanNotice; waiting: number }) {
  const { t } = useTranslation();
  const shown = describe(props.notice, t);
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-2">
      {shown && <InlineNotice tone={shown.tone}>{shown.text}</InlineNotice>}
      {props.waiting > 0 && (
        <p className="m-0 text-caption text-ink-2">
          {t("transfers.new.scanWaiting", { count: props.waiting })}
        </p>
      )}
    </div>
  );
}
