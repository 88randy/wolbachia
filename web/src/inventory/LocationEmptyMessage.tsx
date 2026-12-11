import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";

/** What a location picker says when there are no warehouses yet. */
export function LocationEmptyMessage() {
  const { t } = useTranslation();
  const canCreate = useCan()("location.create");
  return (
    <span className="flex flex-col items-center gap-1 px-2 py-1 text-center">
      <span>{t("inventory.option.noWarehouses")}</span>
      {canCreate && (
        <Link to="/inventory/locations" className="font-semibold">
          {t("inventory.option.createLocation")}
        </Link>
      )}
    </span>
  );
}
