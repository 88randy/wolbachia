import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { FormSection } from "../../components/kit/FormSection";
import { useLabScope } from "../use-lab-scope";
import { labsOptions } from "./pcr-api";
import { targetKey } from "./pcr-status";
import type { PcrWizard } from "./use-pcr-wizard";

/** Step 3: what will be created, before "Crear prueba". */
export function PcrReviewStep({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  const labs = useQuery(labsOptions(useLabScope(), 1, true));
  const { draft } = wizard;
  const lab = labs.data?.results.find((entry) => entry.id === draft.labId);
  return (
    <FormSection title={t("pcr.wizard.step3")} description={t("pcr.wizard.step3Hint")}>
      <FactList
        facts={[
          { id: "lab", label: t("pcr.wizard.summaryLab"), value: lab?.name ?? "" },
          {
            id: "targets",
            label: t("pcr.wizard.summaryTargets"),
            value: draft.targets.map((target) => t(targetKey(target))).join(" · "),
          },
          {
            id: "samples",
            label: t("pcr.wizard.summarySamples"),
            value: [...draft.selected.values()].map((sample) => sample.code).join(", "),
          },
        ]}
      />
    </FormSection>
  );
}
