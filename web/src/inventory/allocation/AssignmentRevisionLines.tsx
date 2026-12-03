import { useTranslation } from "react-i18next";
import type { AssignmentPanelState } from "./use-assignment-panel";

/** Each difference retains its actual lot/piece identity, including removed server lines. */
export function AssignmentRevisionLines({ panel }: { panel: AssignmentPanelState }) {
  const { t } = useTranslation();
  if (panel.revision.changes.length === 0) return <p>{t("allocation.revision.unchangedLines")}</p>;
  return (
    <ul>
      {panel.revision.changes.map(({ line, isRemoved }) => (
        <li key={`${isRemoved ? "before" : "after"}:${line.id}`}>
          {t(isRemoved ? "allocation.revision.removedLine" : "allocation.revision.savedLine")}{" "}
          <span className="font-mono [overflow-wrap:anywhere]">
            {[
              panel.lots.data?.find((lot) => lot.id === line.lot_id)?.code ?? line.lot_id,
              line.piece_code,
              line.quantity,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}
