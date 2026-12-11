import { Snowflake } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { useChangedFrom } from "../../forms/use-changed-from";
import { Button } from "../../ui/Button";
import { SnapshotFreezeFields } from "./SnapshotFreezeFields";
import { useSnapshotFreeze } from "./use-snapshot-freeze";

/**
 * W80 "Congelar cifra" in the list's side panel. The server computes the figure (the form only
 * chooses it) and appends a revision; a busy organization keeps the draft and can be retried.
 */
export function SnapshotFreezeSheet() {
  const { t } = useTranslation();
  const idBase = useId();
  const form = useSnapshotFreeze();
  return (
    <SheetForm
      trigger={
        <Button leadingIcon={<Snowflake aria-hidden="true" />}>{t("snapshots.list.freeze")}</Button>
      }
      title={t("snapshots.form.title")}
      description={t("snapshots.form.description")}
      submitLabel={t("snapshots.list.freeze")}
      canSubmit
      isBusy={form.isBusy}
      failure={form.failure && t(form.failure)}
      isDirty={useChangedFrom(form.draft)}
      onReset={form.reset}
      onSubmit={form.submit}
    >
      <FormSection title={t("snapshots.form.title")}>
        <SnapshotFreezeFields form={form} idBase={idBase} />
      </FormSection>
    </SheetForm>
  );
}
