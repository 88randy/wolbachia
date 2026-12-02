import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { usePeek } from "../../components/kit/use-peek";
import type { OverflowAction } from "../../components/templates/OverflowMenu";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { useQuadrantColumns } from "./use-quadrant-columns";
import { QUADRANT_TABLE, PAGE_SIZE } from "./geography-table";
import { quadrantListOptions } from "./geography-query";
import { pageTableData } from "../../data-table/table-data";
import type { GeographyScope } from "./use-w-15";

type Quadrant = Schemas["Quadrant"];

/** Row menu: open the record (and edit it on the map there), or close the quadrant. */
function useRowMenu(scope: GeographyScope): (row: Quadrant) => OverflowAction[] {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canClose = scope.me.permissions.includes("quadrant.close");
  const canEdit = scope.canPublish || scope.canCreatePoint;
  return (row) => {
    const params = { code: row.code };
    const open = () => void navigate({ to: "/quadrants/$code/versions", params });
    const close = () => void navigate({ to: "/quadrants/$code/closure", params });
    return [
      { id: "open", label: t("mapEditor.action.openRecord"), onSelect: open },
      ...(canEdit ? [{ id: "edit", label: t("mapEditor.action.editOnMap"), onSelect: open }] : []),
      ...(canClose ? [{ id: "close", label: t("closure.actions.close"), onSelect: close }] : []),
    ];
  };
}

export function useQuadrantList(scope: GeographyScope) {
  const controller = useTableUrlState(QUADRANT_TABLE);
  const query = useQuery(quadrantListOptions(scope, controller.state));
  const peek = usePeek();
  const table = {
    columns: useQuadrantColumns(),
    controller,
    data: pageTableData(query, controller.state.page, PAGE_SIZE),
    getRowId: (row: Quadrant) => row.id,
    rowLink: (row: Quadrant) => peek.linkFor(row.code),
    rowMenu: useRowMenu(scope),
  };
  return { table, query };
}
