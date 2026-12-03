import { useId } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { FormSheet, FormSheetCancel, useFormSheetDirty } from "../../components/kit/FormSheet";
import { useChangedFrom } from "../../forms/use-changed-from";
import { FormAlert } from "../../forms/FormAlert";
import { Button } from "../../ui/Button";
import { PermitTypeFields } from "./PermitTypeFields";
import { usePermitTypeForm } from "./use-permit-type-form";

interface Props {
  /** The "Nuevo tipo" button that opens the panel. */
  trigger: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function TypeFooter({ isBusy }: { isBusy: boolean }) {
  const { t } = useTranslation();
  return (
    <FormFooter>
      <FormSheetCancel />
      <Button type="submit" loading={isBusy}>
        {t(isBusy ? "permits.typeForm.busy" : "permits.typeForm.submit")}
      </Button>
    </FormFooter>
  );
}

function PermitTypeForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const form = usePermitTypeForm(onDone);
  useFormSheetDirty(useChangedFrom(form.draft));
  const title = t("permits.typeForm.title");
  const alert = form.alert !== undefined && (
    <FormAlert id={id} title={t("permits.typeForm.failure")} text={t(form.alert)} />
  );
  return (
    <FormLayout
      label={title}
      surface="plain"
      onSubmit={form.submit}
      notices={alert}
      footer={<TypeFooter isBusy={form.isBusy} />}
    >
      <FormSection title={t("permits.typeForm.section")}>
        <FieldGrid>
          <PermitTypeFields form={form} />
        </FieldGrid>
      </FormSection>
    </FormLayout>
  );
}

/** W43 create form in a side panel over the list; a type is immutable once created. */
export function PermitTypeSheet({ trigger, open, onOpenChange }: Props) {
  const { t } = useTranslation();
  return (
    <FormSheet
      title={t("permits.typeForm.title")}
      description={t("permits.types.hint")}
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && (
        <PermitTypeForm
          onDone={() => {
            onOpenChange(false);
          }}
        />
      )}
    </FormSheet>
  );
}
