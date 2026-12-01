import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { TableController } from "../data-table/table-types";
import { useCan } from "../session/use-can";
import { buttonVariants } from "../ui/button-variants";
import { EmptyState } from "../ui/EmptyState";

export function AssignmentEmptyState({ controller }: { controller: TableController }) {
  const { t } = useTranslation();
  const can = useCan();
  if (controller.hasActiveFilters)
    return <EmptyState kind="noResults" onAction={controller.clearFilters} />;
  return (
    <EmptyState
      kind="noData"
      message={`${t("scheduling.assign.empty")} ${t("scheduling.assign.emptyHelp")}`}
      action={
        can("quadrant.read") && (
          <Link to="/quadrants" className={buttonVariants({ variant: "secondary" })}>
            {t("scheduling.assign.emptyAction")}
          </Link>
        )
      }
    />
  );
}
