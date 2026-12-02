import { useTranslation } from "react-i18next";
import { FormFooter } from "../../../components/kit/FormFooter";
import { FormLayout } from "../../../components/kit/FormLayout";
import { FormSection } from "../../../components/kit/FormSection";
import { FormSteps } from "../../../components/kit/FormSteps";
import { PageHeader } from "../../../components/kit/PageHeader";
import { PageShell } from "../../../components/kit/PageShell";
import { useDocumentTitle } from "../../../shell/use-document-title";
import { Button } from "../../../ui/Button";
import { ErrorState } from "../../../ui/ErrorState";
import { Tooltip } from "../../../ui/Tooltip";
import type { CenterRow } from "./centers-api";
import { CloseRow } from "./CloseRow";
import { CloseRowAction } from "./CloseRowAction";
import { DeactivateStep } from "./DeactivateStep";
import { useCloseFlow } from "./use-close-flow";
import type { CloseFlow } from "./use-close-flow";
import { useCloseReason } from "./use-close-reason";
import type { CloseReason } from "./use-close-reason";

function RecheckButton({ flow }: { flow: CloseFlow }) {
  const { t } = useTranslation();
  return (
    <Button variant="secondary" loading={flow.isChecking} onClick={flow.recheck}>
      {t("centersAdmin.close.recheck")}
    </Button>
  );
}

function ChecklistSection({ flow }: { flow: CloseFlow }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("centersAdmin.close.crumb")} description={t("centersAdmin.close.intro")}>
      {flow.isLoadError && <ErrorState onRetry={flow.recheck} />}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {flow.rows.map((row) => (
          <CloseRow key={row.key} row={row}>
            <CloseRowAction row={row} flow={flow} />
          </CloseRow>
        ))}
      </ul>
    </FormSection>
  );
}

/** The submit stays focusable while blocked; its tooltip says what is missing. */
function SubmitButton({ step }: { step: CloseReason }) {
  const { t } = useTranslation();
  const blocked = !step.isReady || !step.isValid;
  const button = (
    <Button
      type="submit"
      variant="destructive"
      aria-disabled={blocked || undefined}
      loading={step.deactivate.isPending}
    >
      {t("centersAdmin.action.deactivate")}
    </Button>
  );
  if (!blocked) return button;
  const why = step.isReady ? "centersAdmin.close.reasonHint" : "centersAdmin.close.blockedHint";
  return <Tooltip content={t(why)}>{button}</Tooltip>;
}

function CloseFooter({ flow, step }: { flow: CloseFlow; step: CloseReason }) {
  const { t } = useTranslation();
  const progress = t("centersAdmin.close.progress", {
    done: flow.readyCount,
    total: flow.blockingTotal,
  });
  return (
    <FormFooter status={<span aria-live="polite">{progress}</span>}>
      <SubmitButton step={step} />
    </FormFooter>
  );
}

/** "Cerrar centro" as a two-step wizard: resolve what blocks it, then give the reason. */
export function CloseChecklist({ center }: { center: CenterRow }) {
  const { t } = useTranslation();
  const flow = useCloseFlow(center);
  const step = useCloseReason(flow);
  const title = t("centersAdmin.close.title", { name: center.name });
  useDocumentTitle(title);
  const steps = [
    { id: "checklist", title: t("centersAdmin.close.crumb") },
    { id: "reason", title: t("centersAdmin.close.final") },
  ];
  return (
    <PageShell>
      <PageHeader title={title} description={center.code} actions={<RecheckButton flow={flow} />} />
      <FormLayout
        label={title}
        steps={<FormSteps items={steps} current={step.isReady ? 1 : 0} />}
        onSubmit={step.onSubmit}
        footer={<CloseFooter flow={flow} step={step} />}
      >
        <ChecklistSection flow={flow} />
        <DeactivateStep step={step} />
      </FormLayout>
    </PageShell>
  );
}
