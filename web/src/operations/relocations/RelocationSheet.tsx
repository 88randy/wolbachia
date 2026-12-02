import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { QuickView, QuickViewPanel } from "../../components/kit/QuickView";
import type { Relocation, RelocationScope } from "./relocations-query";
import { RelocationDecision } from "./RelocationDecision";

interface RelocationSheetProps {
  scope: RelocationScope;
  /** Rows of the current page: the panel titles a proposal by its point code when listed. */
  rows: readonly Relocation[];
}

/** W31 decision in the list's `QuickView` (`?peek=<proposal code>`); draft reasons per proposal. */
export function RelocationSheet({ scope, rows }: RelocationSheetProps) {
  const { t } = useTranslation();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  return (
    <QuickView kind={t("relocations.workspace.decision")}>
      {(code) => (
        <QuickViewPanel
          title={rows.find((row) => row.code === code)?.point_code}
          description={t("relocations.workspace.samePoint")}
        >
          <RelocationPeek
            key={`${scope.context}:${code}`}
            scope={scope}
            code={code}
            reason={reasons[code] ?? ""}
            setReasons={setReasons}
          />
        </QuickViewPanel>
      )}
    </QuickView>
  );
}

interface RelocationPeekProps {
  scope: RelocationScope;
  code: string;
  reason: string;
  setReasons: (update: (previous: Record<string, string>) => Record<string, string>) => void;
}

function RelocationPeek({ setReasons, ...props }: RelocationPeekProps) {
  const { code } = props;
  // Stable per proposal: the decision clears it from an effect when access is lost.
  const onReasonChange = useCallback(
    (reason: string) => {
      setReasons((previous) => ({ ...previous, [code]: reason }));
    },
    [code, setReasons],
  );
  return <RelocationDecision {...props} onReasonChange={onReasonChange} />;
}
