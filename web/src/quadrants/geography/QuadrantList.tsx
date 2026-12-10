import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { FileUp, Map as MapIcon, Plus } from "lucide-react";
import { ListPage } from "../../components/kit/ListPage";
import { Section } from "../../components/kit/Section";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { buttonVariants } from "../../ui/button-variants";
import type { GeographyScope } from "./use-w-15";
import { LazyGeographyMap } from "./LazyGeographyMap";
import { QuadrantQuickView } from "./QuadrantQuickView";
import { useQuadrantList } from "./use-quadrant-list";

function ListActions({ scope }: { scope: GeographyScope }) {
  const { t } = useTranslation();
  return (
    <>
      {scope.canCreateQuadrant && (
        <Link
          to="/quadrants/editor"
          search={{ tool: "quadrant" }}
          className={buttonVariants({ variant: "secondary" })}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t("geography.page.create")}
        </Link>
      )}
      {scope.canCreateQuadrant && (
        <Link to="/quadrants/import" className={buttonVariants({ variant: "secondary" })}>
          <FileUp aria-hidden="true" className="size-4" />
          {t("mapEditor.import.open")}
        </Link>
      )}
      {(scope.canPublish || scope.canCreatePoint) && (
        <Link to="/quadrants/editor" className={buttonVariants({ variant: "primary" })}>
          <MapIcon aria-hidden="true" className="size-4" />
          {t("mapEditor.action.open")}
        </Link>
      )}
    </>
  );
}

/** W22 on the list template: the quadrant table beside the map of the same page of rows. */
export function QuadrantList({ scope }: { scope: GeographyScope }) {
  const { t } = useTranslation();
  const list = useQuadrantList(scope);
  const rows = list.query.data?.results ?? [];
  return (
    <ListPage
      title={t("geography.page.title")}
      actions={<ListActions scope={scope} />}
      quickView={<QuadrantQuickView rows={rows} isLoading={list.query.isLoading} />}
    >
      <FilterBar controller={list.table.controller} />
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <DataTable density="compact" caption={t("geography.page.list")} {...list.table} />
        <div className="min-w-0 xl:sticky xl:top-4">
          <Section title={t("geography.map.label")} inset="flush">
            <LazyGeographyMap quadrants={rows} />
          </Section>
        </div>
      </div>
    </ListPage>
  );
}
