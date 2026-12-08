import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { useChangedFrom } from "../../forms/use-changed-from";
import { Button } from "../../ui/Button";
import { Tooltip } from "../../ui/Tooltip";
import { useLabScope } from "../use-lab-scope";
import { LarvalCountFields } from "./LarvalCountFields";
import { LarvalVisitFields } from "./LarvalVisitFields";
import { larvalProtocolsOptions } from "./larval-query";
import { useLarvalForm } from "./use-larval-form";

/** Module off: the button stays focusable and its tooltip says why it cannot be used. */
function BlockedCreateButton({ reason }: { reason: string }) {
  const { t } = useTranslation();
  return (
    <Tooltip content={reason}>
      <Button aria-disabled leadingIcon={<Plus aria-hidden="true" />}>
        {t("larval.list.create")}
      </Button>
    </Tooltip>
  );
}

/** The captured protocol is the first (current) one; its species fill the picker. */
function LarvalCreateForm() {
  const { t } = useTranslation();
  const idBase = useId();
  const protocol = useQuery(larvalProtocolsOptions(useLabScope())).data?.[0];
  const form = useLarvalForm(protocol?.code ?? "");
  return (
    <SheetForm
      trigger={<Button leadingIcon={<Plus aria-hidden="true" />}>{t("larval.list.create")}</Button>}
      title={t("larval.form.title")}
      description={t("larval.form.description")}
      submitLabel={t("larval.list.create")}
      canSubmit={protocol !== undefined}
      blockedReason={t("larval.form.blocked")}
      isBusy={form.isBusy}
      failure={form.failure && t(form.failure)}
      isDirty={useChangedFrom(form.draft)}
      onReset={form.reset}
      onSubmit={form.submit}
    >
      <FormSection title={t("larval.form.title")}>
        <div className="flex flex-col gap-5">
          <LarvalVisitFields form={form} idBase={idBase} species={protocol?.species ?? []} />
          <LarvalCountFields form={form} idBase={idBase} />
        </div>
      </FormSection>
    </SheetForm>
  );
}

/** W42 "Nueva encuesta" in the list's side panel: where, when, species and the six counts. */
export function LarvalCreateSheet({ blockedReason }: { blockedReason?: string }) {
  if (blockedReason !== undefined) return <BlockedCreateButton reason={blockedReason} />;
  return <LarvalCreateForm />;
}
