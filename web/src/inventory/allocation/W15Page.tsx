import { useTranslation } from "react-i18next";
import { hasCenterScope } from "../../centers/center-selection";
import { useMe } from "../../session/use-me";
import { can } from "../../session/can";
import { useDocumentTitle } from "../../shell/use-document-title";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { InfoHint } from "../../ui/InfoHint";
import { InlineNotice } from "../../ui/InlineNotice";
import { useInventoryContext } from "../use-inventory-context";
import { AssignmentWorkspace } from "./AssignmentWorkspace";
import { useAssignmentRoute } from "./use-assignment-route";

/** W15 new assignment on the kit form template. A scope or session change remounts the workspace. */
export function W15Page() {
  const { t } = useTranslation();
  const scope = useInventoryContext();
  const me = useMe();
  const route = useAssignmentRoute();
  useDocumentTitle(t("allocation.assignment.title"));
  if (!hasCenterScope(me.scope))
    return <InlineNotice tone="warning">{t("allocation.page.denied")}</InlineNotice>;
  return (
    <PageShell>
      <PageHeader
        title={t("allocation.assignment.title")}
        description={
          <>
            {t("allocation.assignment.description")}
            <InfoHint text={t("allocation.assignment.hint")} />
          </>
        }
      />
      <AssignmentWorkspace
        key={scope.context}
        scope={scope}
        date={route.date}
        onDateChange={route.setDate}
        courierId={route.courierId}
        canAllocate={can(me, "inventory.allocate")}
      />
    </PageShell>
  );
}
