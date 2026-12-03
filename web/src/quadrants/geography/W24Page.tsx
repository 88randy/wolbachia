import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { FilterBar } from "../../data-table/FilterBar";
import { QuickFilter } from "../../data-table/QuickFilter";
import type { SelectFilter, TableController } from "../../data-table/table-types";
import { useSearch } from "@tanstack/react-router";
import { RECORD_TABLE, RESOURCE_TABLE } from "./geography-table";
import type { GeographyScope } from "./use-w-15";
import { QuadrantHistory } from "./QuadrantHistory";
import { BlocksTable } from "./BlocksTable";
import { PointsTable } from "./PointsTable";
import { BlockTools } from "./BlockTools";
interface Props {
  scope: GeographyScope;
  quadrant: Schemas["Quadrant"];
}

/** The history / blocks / points tabs, placed in the toolbar row of the visible table. */
function ViewTabs({ controller }: { controller: TableController }) {
  const filter = controller.config.filters.find(
    (item): item is SelectFilter => item.key === "view" && item.kind === "select",
  );
  if (!filter) return null;
  return (
    <QuickFilter
      filter={filter}
      value={controller.state.filters["view"]}
      onChange={(next) => {
        controller.setFilter("view", next);
      }}
    />
  );
}

export function W24Page({ scope, quadrant }: Props) {
  const { t } = useTranslation();
  const selected = useSearch({ strict: false })["view"];
  const config = selected === "blocks" || selected === "points" ? RESOURCE_TABLE : RECORD_TABLE;
  const controller = useTableUrlState(config, { ignoredPrefixes: ["history_"] });
  const view = controller.state.filters["view"] ?? "history";
  const tabs = <ViewTabs controller={controller} />;
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label={t("geography.points.title")}>
      {view === "history" ? (
        <QuadrantHistory scope={scope} quadrant={quadrant.id} start={tabs} />
      ) : (
        <FilterBar controller={controller} />
      )}
      {view === "blocks" && (
        <BlocksTable scope={scope} quadrant={quadrant.id} controller={controller} />
      )}
      {view === "points" && (
        <PointsTable
          scope={scope}
          quadrant={quadrant.id}
          quadrantCode={quadrant.code}
          controller={controller}
        />
      )}
      <BlockTools scope={scope} quadrant={quadrant} />
    </section>
  );
}
