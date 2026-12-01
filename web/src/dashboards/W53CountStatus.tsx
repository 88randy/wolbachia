import { useTranslation } from "react-i18next";
import { StatusPill } from "../ui/StatusPill";

export function W53CountStatus({ isCurrent }: { isCurrent: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="font-mono uppercase">
      <StatusPill tone={isCurrent ? "success" : "neutral"}>
        {t(isCurrent ? "analytics.w53.currentCount" : "analytics.w53.notCurrentCount")}
      </StatusPill>
    </span>
  );
}
