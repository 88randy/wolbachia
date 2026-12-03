import { useQuery } from "@tanstack/react-query";
import { Bug, Plus, Shield } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "@/components/ui/textarea";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { FormSection } from "../../components/kit/FormSection";
import { Button } from "../../ui/Button";
import { useLabScope } from "../use-lab-scope";
import { LabDialog } from "./LabDialog";
import { ChoiceCard, LabeledSelect } from "./PcrFields";
import { PCR_TARGETS, labsOptions } from "./pcr-api";
import type { PcrTarget } from "./pcr-api";
import { targetKey } from "./pcr-status";
import type { PcrWizard } from "./use-pcr-wizard";

/** Toggle one target, keeping the API order (Wolbachia, dengue). */
function toggled(current: readonly PcrTarget[], target: PcrTarget): PcrTarget[] {
  if (current.includes(target)) return current.filter((value) => value !== target);
  return PCR_TARGETS.filter((value) => value === target || current.includes(value));
}

function TargetChoice({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  const { targets } = wizard.draft;
  return (
    <fieldset className="col-span-full m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-1.5 p-0 text-label font-semibold text-ink">
        {t("pcr.wizard.targets")}
      </legend>
      <div className="flex flex-wrap gap-3">
        {PCR_TARGETS.map((target) => (
          <ChoiceCard
            key={target}
            checked={targets.includes(target)}
            title={t(targetKey(target))}
            icon={
              target === "wolbachia" ? (
                <Shield aria-hidden="true" className="size-5" />
              ) : (
                <Bug aria-hidden="true" className="size-5" />
              )
            }
            onToggle={() => {
              wizard.update({ targets: toggled(targets, target) });
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** "Agregar laboratorio" on the control line of the picker (the button base aligns to the top). */
function AddLab({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  const icon = <Plus aria-hidden="true" />;
  return (
    <LabDialog
      trigger={
        <Button variant="secondary" className="self-end" leadingIcon={icon}>
          {t("pcr.wizard.addLab")}
        </Button>
      }
      onSaved={(saved) => {
        wizard.update({ labId: saved.id });
      }}
    />
  );
}

function LabChoice({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  const labs = useQuery(labsOptions(useLabScope(), 1, true));
  return (
    <div className="col-span-full flex min-w-0 flex-wrap items-end gap-2">
      <div className="max-w-md min-w-0 flex-1 basis-64">
        <LabeledSelect
          label={t("pcr.wizard.lab")}
          value={wizard.draft.labId}
          options={(labs.data?.results ?? []).map((lab) => ({ value: lab.id, label: lab.name }))}
          placeholder={t("pcr.wizard.labPlaceholder")}
          onChange={(labId) => {
            wizard.update({ labId });
          }}
        />
      </div>
      <AddLab wizard={wizard} />
    </div>
  );
}

function NotesField({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="col-span-full flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-label font-semibold text-ink">
        {t("pcr.wizard.notes")}
      </label>
      <Textarea
        id={id}
        value={wizard.draft.notes}
        maxLength={1000}
        rows={3}
        onChange={(event) => {
          wizard.update({ notes: event.currentTarget.value });
        }}
      />
    </div>
  );
}

/** Step 1: the external laboratory, what it will look for, and notes for it. */
export function PcrLabStep({ wizard }: { wizard: PcrWizard }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("pcr.wizard.step1")} description={t("pcr.wizard.step1Hint")}>
      <FieldGrid>
        <LabChoice wizard={wizard} />
        <TargetChoice wizard={wizard} />
        <NotesField wizard={wizard} />
      </FieldGrid>
    </FormSection>
  );
}
