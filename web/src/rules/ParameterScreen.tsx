import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { RecordPage } from "../components/kit/RecordPage";
import { useCan } from "../session/use-can";
import { useBreadcrumbLabel } from "../shell/breadcrumb-labels";
import { NewVersionForm } from "./NewVersionForm";
import { ParameterSummary } from "./ParameterSummary";
import { VersionHistory } from "./VersionHistory";
import { useParameterLabels } from "./parameter-labels";
import {
  CATALOG_READ,
  RULE_VERSION_CREATE,
  RULE_VERSION_READ,
  RULE_VERSION_VOID,
} from "./permissions";
import type { RuleParameter } from "./rules-query";

/** W62 record: the new-version form and the versions in the main column, the value in the rail. */
export function ParameterScreen({
  parameter,
  notice,
}: {
  parameter: RuleParameter;
  notice: ReactNode;
}) {
  const { t } = useTranslation();
  const can = useCan();
  const canVoid = can(RULE_VERSION_VOID) && can(CATALOG_READ);
  const name = useParameterLabels().name(parameter.key);
  useBreadcrumbLabel(`/settings/rule-parameters/${parameter.key}`, name);
  return (
    <RecordPage
      kind={t("rules.detail.kind")}
      code={name}
      subtitle={<span className="font-mono">{parameter.key}</span>}
      notices={notice}
      rail={<ParameterSummary parameter={parameter} />}
    >
      {can(RULE_VERSION_CREATE) && <NewVersionForm parameter={parameter} />}
      {can(RULE_VERSION_READ) && <VersionHistory parameter={parameter} canVoid={canVoid} />}
    </RecordPage>
  );
}
