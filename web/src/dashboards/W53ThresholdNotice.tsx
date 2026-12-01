import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";
import { InlineNotice } from "../ui/InlineNotice";

/** No scientific thresholds are inferred from sample design values. */
export function W53ThresholdNotice() {
  const { t } = useTranslation();
  const can = useCan();
  const canReadBands = can("entomology_band_version.read");
  const action =
    canReadBands || can("rule_parameter_version.read") ? (
      <Link
        to={canReadBands ? "/settings/entomology-bands" : "/settings/rule-parameters"}
        className="font-semibold text-action underline"
      >
        {t("analytics.w53.reviewRules")}
      </Link>
    ) : undefined;
  return (
    <InlineNotice action={action}>
      <p>{t("analytics.w53.noThresholds")}</p>
    </InlineNotice>
  );
}
