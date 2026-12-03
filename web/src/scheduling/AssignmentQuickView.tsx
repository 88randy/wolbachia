import { useTranslation } from "react-i18next";
import { QuickViewRows } from "../components/kit/QuickViewRows";
import { AssignmentHistory } from "./AssignmentHistory";
import type { AssignmentBoard } from "./use-assignment-board";

/** W25 quick view (`?peek=<quadrant code>`): the current courier and the assignment history. */
export function AssignmentQuickView({ board }: { board: AssignmentBoard }) {
  const { t } = useTranslation();
  return (
    <QuickViewRows
      kind={t("scheduling.assign.quadrant")}
      rows={board.rows}
      codeOf={(row) => row.code}
      isLoading={board.isPending}
    >
      {(row) => ({
        description: t("scheduling.history.current", {
          name: board.nameOf(row.courier),
          revision: row.revision,
        }),
        content: <AssignmentHistory quadrant={row.quadrant} />,
      })}
    </QuickViewRows>
  );
}
