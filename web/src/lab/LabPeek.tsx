import { useTranslation } from "react-i18next";
import { QuickViewPanel } from "../components/kit/QuickView";
import { InlineNotice } from "../ui/InlineNotice";
import { Skeleton } from "../ui/Skeleton";
import type { LabDetail } from "./lab-detail";

const SKELETON_ROWS = 5;

/** A lab row in the list's quick view; a code that is not on the page says so. */
export function LabPeek({ detail, isLoading }: { detail?: LabDetail; isLoading: boolean }) {
  const { t } = useTranslation();
  if (detail)
    return (
      <QuickViewPanel title={detail.title} status={detail.status} description={detail.description}>
        <div className="flex flex-col gap-5">{detail.content}</div>
      </QuickViewPanel>
    );
  return (
    <QuickViewPanel>
      {isLoading ? (
        <div className="flex flex-col gap-3" role="status" aria-label={t("states.loading.label")}>
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton key={index} />
          ))}
        </div>
      ) : (
        <InlineNotice>{t("kit.quickView.notOnPage")}</InlineNotice>
      )}
    </QuickViewPanel>
  );
}
