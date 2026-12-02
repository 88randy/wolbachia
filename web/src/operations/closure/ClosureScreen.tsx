import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { FormSteps } from "../../components/kit/FormSteps";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { Button } from "../../ui/Button";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { ClosureAction } from "./ClosureAction";
import { ClosureBlockers } from "./ClosureBlockers";
import { ClosureOutcome } from "./ClosureOutcome";
import { ClosurePlanRemovals } from "./ClosurePlanRemovals";
import type { Readiness } from "./closure-policy";
import type { ClosureModel } from "./use-closure-model";

interface Props {
  model: ClosureModel;
  readiness: Readiness;
}

/** Closing goes through the confirmation dialog, never a plain submit (Enter in a field). */
function ignoreSubmit(event: { preventDefault: () => void }) {
  event.preventDefault();
}

function ClosureFooter({ model, readiness }: Props) {
  const { t } = useTranslation();
  const { query, isRecordFetching, quadrant, write, refresh } = model;
  return (
    <FormFooter>
      <Button
        variant="secondary"
        leadingIcon={<RefreshCw aria-hidden="true" />}
        loading={query.isFetching}
        onClick={refresh}
      >
        {t("closure.actions.refresh")}
      </Button>
      <ClosureAction
        quadrant={quadrant}
        readiness={readiness}
        write={write}
        isCurrent={!query.isFetching && !isRecordFetching && !query.error}
      />
    </FormFooter>
  );
}

/** Step 1 is current while blockers remain, step 2 once the closure can be confirmed. */
function ClosureSteps({ readiness }: { readiness: Readiness }) {
  const { t } = useTranslation();
  const items = [
    { id: "resolve", title: t("closure.steps.resolve") },
    { id: "confirm", title: t("closure.steps.confirm") },
  ];
  return <FormSteps items={items} current={readiness.blockers.length > 0 ? 0 : 1} />;
}

/** Refreshing and a failed read, above the steps; nothing when the evidence is current. */
function ClosureNotices({ model }: { model: ClosureModel }) {
  const { query, isRecordFetching, refresh } = model;
  if (!query.isFetching && !isRecordFetching && !query.error) return null;
  return (
    <>
      {(query.isFetching || isRecordFetching) && <Refreshing />}
      {query.error && <ErrorState onRetry={refresh} />}
    </>
  );
}

function ClosureSections({ model, readiness }: Props) {
  const { t } = useTranslation();
  const { quadrant, write, refresh } = model;
  return (
    <>
      <FormSection title={t("closure.steps.resolve")} description={t("closure.readiness.blocked")}>
        <ClosureBlockers readiness={readiness} quadrantCode={quadrant.code} refresh={refresh} />
        <ClosurePlanRemovals quadrantId={quadrant.id} readiness={readiness} refresh={refresh} />
      </FormSection>
      <FormSection
        title={t("closure.steps.confirm")}
        description={t("closure.confirm.consequence")}
      >
        <ClosureOutcome result={write.result} receipt={readiness.closure} />
      </FormSection>
    </>
  );
}

/** W33 as a two-step wizard on the form template: resolve the blockers, then confirm the closure. */
export function ClosureScreen({ model, readiness }: Props) {
  const { t } = useTranslation();
  const { quadrant } = model;
  return (
    <PageShell>
      <PageHeader
        title={t("closure.page.title", { code: quadrant.code })}
        description={t("closure.page.purpose")}
      />
      <FormLayout
        label={t("closure.readiness.title")}
        onSubmit={ignoreSubmit}
        steps={<ClosureSteps readiness={readiness} />}
        notices={<ClosureNotices model={model} />}
        footer={<ClosureFooter model={model} readiness={readiness} />}
      >
        <ClosureSections model={model} readiness={readiness} />
      </FormLayout>
    </PageShell>
  );
}
