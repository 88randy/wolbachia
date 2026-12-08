import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Select } from "../../forms/Select";
import { TextField } from "../../forms/TextField";
import { Button } from "../../ui/Button";
import { DialogFooter } from "../../ui/DialogFooter";
import { InlineNotice } from "../../ui/InlineNotice";
import { ModalDialog } from "../../ui/ModalDialog";
import type { ReprintChoice, ReprintReasonForm } from "./use-reprint-reason";
import { useReasonLabel, useReprintReason } from "./use-reprint-reason";

function ReasonSelect({ form, id }: { form: ReprintReasonForm; id: string }) {
  const { t } = useTranslation();
  const labelOf = useReasonLabel();
  const placeholder = t(form.isLoading ? "labelFlow.reprint.loading" : "labelFlow.reprint.choose");
  const options = [
    { value: "", label: placeholder },
    ...form.items.map((item) => ({ value: item.code, label: labelOf(item) })),
  ];
  return (
    <Select
      id={id}
      label={t("labelFlow.reprint.reason")}
      options={options}
      value={form.code}
      required
      disabled={form.isLoading}
      {...(form.problem === "reason" ? { error: t("labelFlow.reprint.reasonRequired") } : {})}
      onChange={(event) => {
        form.chooseCode(event.target.value);
      }}
    />
  );
}

/** "Other (specify)" needs its text; every other reason is only the code. */
function ReasonFields({ form }: { form: ReprintReasonForm }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <ReasonSelect form={form} id={`${id}-reason`} />
      {form.isOther && (
        <TextField
          id={`${id}-text`}
          label={t("labelFlow.reprint.text")}
          value={form.text}
          required
          maxLength={1000}
          error={form.problem === "text" ? t("labelFlow.reprint.textRequired") : undefined}
          onChange={(event) => {
            form.setText(event.target.value);
          }}
        />
      )}
    </>
  );
}

function CatalogError({ form }: { form: ReprintReasonForm }) {
  const { t } = useTranslation();
  if (!form.isError) return null;
  return (
    <InlineNotice
      tone="critical"
      action={
        <Button variant="secondary" size="sm" onClick={form.retry}>
          {t("common.actions.retry")}
        </Button>
      }
    >
      <p>{t("labelFlow.reprint.catalogError")}</p>
    </InlineNotice>
  );
}

interface ReprintDialogProps {
  /** Codes of the lots that already have a printed label. */
  codes: readonly string[];
  onConfirm: (choice: ReprintChoice) => void;
  onCancel: () => void;
}

function ReprintForm({ codes, onConfirm, onCancel }: ReprintDialogProps) {
  const { t } = useTranslation();
  const form = useReprintReason();
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const choice = form.submit();
        if (choice) onConfirm(choice);
      }}
    >
      <p className="m-0 text-label text-ink-2">{t("labelFlow.reprint.description")}</p>
      <p className="m-0 font-mono text-label text-ink">{codes.join(", ")}</p>
      <CatalogError form={form} />
      <ReasonFields form={form} />
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={form.isLoading || form.isError}>
          {t("labelFlow.reprint.confirm")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Why a label is printed again: a reason from the catalog ("Other" needs text). Mount to open. */
export function ReprintDialog(props: ReprintDialogProps) {
  const { t } = useTranslation();
  return (
    <ModalDialog title={t("labelFlow.reprint.title")} onClose={props.onCancel}>
      <ReprintForm {...props} />
    </ModalDialog>
  );
}
