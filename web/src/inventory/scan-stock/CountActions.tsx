import { useTranslation } from "react-i18next";
import { GuardedButton } from "../../components/kit/GuardedButton";
import { useRetryWindow } from "../../quadrants/geography/use-retry-window";
import { InlineNotice } from "../../ui/InlineNotice";
import type { LocationCount } from "./use-location-count";

function useBlocks(model: LocationCount) {
  const { t } = useTranslation();
  const { failure } = model;
  const isWaiting = useRetryWindow(failure?.retryAt ?? 0);
  const busy = failure && isWaiting ? t(failure.key, { seconds: failure.seconds }) : null;
  return {
    compare: model.codes.length === 0 ? t("stockScan.count.needUnits") : busy,
    close: model.preview ? busy : t("stockScan.count.needCompare"),
  };
}

function Failure({ model }: { model: LocationCount }) {
  const { t } = useTranslation();
  if (!model.failure) return null;
  return (
    <InlineNotice tone="critical">
      <p role="alert">{t(model.failure.key, { seconds: model.failure.seconds })}</p>
    </InlineNotice>
  );
}

/**
 * Compare (a preview that records nothing) and Close (records the count). Both stay focusable
 * when blocked and say why, so a keyboard user is never left guessing.
 */
export function CountActions({ model }: { model: LocationCount }) {
  const { t } = useTranslation();
  const blocks = useBlocks(model);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <GuardedButton
          variant="secondary"
          loading={model.isBusy}
          blockedReason={blocks.compare}
          onClick={() => void model.compare()}
        >
          {t("stockScan.count.compare")}
        </GuardedButton>
        <GuardedButton
          loading={model.isBusy}
          blockedReason={blocks.close}
          onClick={() => void model.close()}
        >
          {t("stockScan.count.close")}
        </GuardedButton>
        {blocks.close && <span className="text-label text-ink-2">{blocks.close}</span>}
      </div>
      <Failure model={model} />
    </div>
  );
}
