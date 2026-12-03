import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { scopeModeLabel } from "./scope-labels";

/** Centers and quadrants of a profile's scope, on one line ("Centros: Todos · Cuadrantes: Todos"). */
export function ProfileScopeSummary({ scope }: { scope: Schemas["MeScope"] }) {
  const { t } = useTranslation();
  return (
    <dl className="m-0 flex flex-wrap gap-x-3 gap-y-0.5 text-label">
      <div className="flex gap-1">
        <dt className="text-ink-2">{t("orgAdmin.scope.centers")}</dt>
        <dd className="m-0">{t(scopeModeLabel(scope.centers))}</dd>
      </div>
      <div className="flex gap-1">
        <dt className="text-ink-2">{t("orgAdmin.scope.quadrants")}</dt>
        <dd className="m-0">{t(scopeModeLabel(scope.quadrants))}</dd>
      </div>
    </dl>
  );
}
