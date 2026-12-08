import { useQuery } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { Button } from "../../ui/Button";
import { Switch } from "../../ui/Switch";
import { useLabScope } from "../use-lab-scope";
import { larvalModuleOptions, larvalProtocolsOptions, METRIC_LABELS } from "./larval-query";
import type { LarvalMetric } from "./larval-query";
import { useLarvalModuleForm } from "./use-larval-module";

type ModuleForm = ReturnType<typeof useLarvalModuleForm>;

function isKnownMetric(code: string): code is LarvalMetric {
  return code in METRIC_LABELS;
}

function MetricSwitches({ form }: { form: ModuleForm }) {
  const { t } = useTranslation();
  const metrics = useQuery(larvalProtocolsOptions(useLabScope())).data?.[0]?.metrics ?? [];
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {metrics.map(({ code }) => (
        <li key={code}>
          <Switch
            label={isKnownMetric(code) ? t(METRIC_LABELS[code]) : code}
            isOn={form.draft?.adopted.includes(code) ?? false}
            onChange={(isOn) => {
              form.toggleMetric(code, isOn);
            }}
          />
        </li>
      ))}
    </ul>
  );
}

function ModuleFields({ form }: { form: ModuleForm }) {
  const { t } = useTranslation();
  return (
    <>
      <FormSection title={t("larval.module.enabled")}>
        <Switch
          label={t("larval.module.enabled")}
          isOn={form.draft?.enabled ?? false}
          onChange={form.setEnabled}
        />
      </FormSection>
      <FormSection title={t("larval.module.metrics")}>
        <MetricSwitches form={form} />
      </FormSection>
    </>
  );
}

/**
 * W42 module settings in a side panel, for `larval_module.enable`: turn the module on or off and
 * choose which indices the organization adopts. History is appended by the server.
 */
export function LarvalModuleSheet() {
  const { t } = useTranslation();
  const form = useLarvalModuleForm(useQuery(larvalModuleOptions(useLabScope())).data);
  return (
    <SheetForm
      trigger={
        <Button variant="secondary" leadingIcon={<Settings2 aria-hidden="true" />}>
          {t("larval.module.open")}
        </Button>
      }
      title={t("larval.module.title")}
      description={t("larval.module.description")}
      submitLabel={t("larval.module.save")}
      canSubmit={form.draft !== undefined}
      isBusy={form.isBusy}
      failure={form.failure && t(form.failure)}
      isDirty={form.isDirty}
      onReset={form.reset}
      onSubmit={form.submit}
    >
      <ModuleFields form={form} />
    </SheetForm>
  );
}
