import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";

/** No scientific thresholds are inferred: the way to review them, for whoever may read them. */
export function W53ThresholdAction() {
  const { t } = useTranslation();
  const can = useCan();
  const canReadBands = can("entomology_band_version.read");
  if (!canReadBands && !can("rule_parameter_version.read")) return null;
  return (
    <Link
      to={canReadBands ? "/settings/entomology-bands" : "/settings/rule-parameters"}
      className="font-semibold text-action underline"
    >
      {t("analytics.w53.reviewRules")}
    </Link>
  );
}
