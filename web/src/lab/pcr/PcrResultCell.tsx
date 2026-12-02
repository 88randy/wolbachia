import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { OverflowMenu } from "../../components/templates/OverflowMenu";
import type { PcrTarget } from "./pcr-api";

type PcrResult = Schemas["PcrResult"];

interface PcrResultCellProps {
  target: PcrTarget;
  result: PcrResult | undefined;
  /** Opens "void result" (a reason is required); omitted when the user may not void it. */
  onVoid?: (resultId: string) => void;
}

/**
 * One target's current result of one sample: outcome badge, serotype and Ct. A Wolbachia result
 * other than "invalid" is locked (it fed a release decision), so it offers no void.
 */
export function PcrResultCell({ target, result, onVoid }: PcrResultCellProps) {
  const { t } = useTranslation();
  if (!result) return <span className="text-ink-2">{t("pcr.outcome.pending")}</span>;
  const isLocked = target === "wolbachia" && result.outcome !== "invalid";
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <StatusBadge domain={`${target}Outcome`} state={result.outcome} />
      {result.serotype && <span className="font-semibold">{result.serotype}</span>}
      {result.ct_value && (
        <span className="font-mono text-ink-2 tabular-nums">{`${t("pcr.col.ct")} ${result.ct_value}`}</span>
      )}
      {onVoid && !isLocked && (
        <OverflowMenu
          size="sm"
          actions={[
            {
              id: "void",
              label: t("pcr.detail.voidResult"),
              destructive: true,
              onSelect: () => {
                onVoid(result.id);
              },
            },
          ]}
        />
      )}
    </span>
  );
}
