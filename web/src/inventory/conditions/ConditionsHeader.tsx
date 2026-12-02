import { Link, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { buttonVariants } from "../../ui/button-variants";
import type { InventoryReadContext } from "../inventory-read-context";
import { conditionReturnSearch } from "./condition-return-search";

/** Open the lot and refresh: the page actions of the conditions record (W18). */
export function ConditionsActions({
  code,
  context,
  onReview,
}: {
  code: string;
  context: InventoryReadContext;
  onReview: () => void;
}) {
  const { t } = useTranslation();
  const search = conditionReturnSearch(context, useSearch({ strict: false }));
  return (
    <>
      <Link
        to="/inventory/lots/$code"
        params={{ code }}
        search={search}
        className={buttonVariants({ variant: "secondary" })}
      >
        {t("conditions.action.lot")}
      </Link>
      <Button variant="secondary" onClick={onReview}>
        {t("common.actions.retry")}
      </Button>
    </>
  );
}
