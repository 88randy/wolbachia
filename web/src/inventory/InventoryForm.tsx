import { useTranslation } from "react-i18next";
import { DialogFooter } from "../ui/DialogFooter";
import { Button } from "../ui/Button";
import { SupplyIdentityFields } from "./supplies/SupplyIdentityFields";
import { SupplyProtocolFields } from "./supplies/SupplyProtocolFields";
import { InventoryFormFeedback } from "./InventoryFormFeedback";
import { useInventoryForm } from "./use-inventory-form";
import type { InventoryKind, InventoryRecord } from "./inventory-links";
import type { InventoryFieldsProps } from "./inventory-form-types";
import styles from "./inventory.module.css";
import { LotIdentityFields } from "./lots/LotIdentityFields";
import { LotBiologicalFields } from "./lots/LotBiologicalFields";
import { LotScanFill } from "./lots/LotScanFill";
import { LotPlacementFields } from "./lots/LotPlacementFields";
import { LocationFields } from "./locations/LocationFields";
import { LotProtocolSummary } from "./lots/LotProtocolSummary";
import { Card } from "../ui/Card";
import { FormActions } from "../components/templates/FormGrid";
import { FormSection } from "../components/templates/FormSection";
import { FormSection as KitSection } from "../components/kit/FormSection";
import { FormLayout } from "../components/kit/FormLayout";
import { FormFooter } from "../components/kit/FormFooter";
import { InventoryFacts } from "./InventoryFacts";
interface Props {
  kind: InventoryKind;
  onCancel?: () => void;
  record?: InventoryRecord;
  isVerifying?: boolean;
  onSaved: (record: InventoryRecord) => void;
}
function Fields({ kind, fields }: { kind: InventoryKind; fields: InventoryFieldsProps }) {
  const { t } = useTranslation();
  if (kind === "supplies")
    return (
      <>
        <FormSection title={t("inventory.section.supplyData")}>
          <SupplyIdentityFields {...fields} />
        </FormSection>
        <SupplyProtocolFields {...fields} />
      </>
    );
  if (kind === "locations") return <LocationFields {...fields} />;
  return (
    <>
      {!fields.previous && <LotScanFill {...fields} />}
      <KitSection title={t("inventory.section.lotWhat")}>
        <LotIdentityFields {...fields} />
      </KitSection>
      <KitSection title={t("inventory.section.lotWhere")}>
        <LotPlacementFields {...fields} />
      </KitSection>
      <KitSection
        title={t("inventory.section.lotBiological")}
        description={t("inventory.section.lotBiologicalHint")}
      >
        <LotBiologicalFields {...fields} />
      </KitSection>
      <LotProtocolSummary {...fields} />
    </>
  );
}
export function InventoryForm(props: Props) {
  const form = useInventoryForm(props);
  const busy = form.isBusy || form.isChecking || props.isVerifying === true;
  const fields = fieldsOf(form, busy);
  if (props.kind === "lots" && !props.onCancel)
    return <LotPageForm {...props} form={form} busy={busy} fields={fields} />;
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
    >
      <FormRecovery form={form} record={props.record} busy={busy} />
      <Fields kind={props.kind} fields={fields} />
      <SubmitAction form={form} busy={busy} {...props} />
    </form>
  );
}
type PageFormProps = Props & {
  form: ReturnType<typeof useInventoryForm>;
  busy: boolean;
  fields: InventoryFieldsProps;
};

/** W10 on the kit form template: sections with one label column and a sticky footer. */
function LotPageForm({ form, busy, fields, ...props }: PageFormProps) {
  const { t } = useTranslation();
  return (
    <FormLayout
      label={t(props.record ? "inventory.action.save" : "inventory.page.newLot")}
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
      notices={<FormRecovery form={form} record={props.record} busy={busy} />}
      footer={
        <FormFooter status={props.record ? undefined : t("inventory.state.draft")}>
          <SubmitButton form={form} busy={busy} record={props.record} kind={props.kind} />
        </FormFooter>
      }
    >
      <Fields kind={props.kind} fields={fields} />
    </FormLayout>
  );
}
function FormRecovery({
  form,
  record,
  busy,
}: {
  form: ReturnType<typeof useInventoryForm>;
  record?: InventoryRecord;
  busy: boolean;
}) {
  return (
    <>
      <InventoryFormFeedback
        failure={form.failure}
        invalid={form.invalid}
        disabled={busy}
        onReview={form.review}
        onReconcile={() => {
          void form.reconcile();
        }}
      />
      {form.failure?.conflict && record && <ConflictFacts record={record} />}
    </>
  );
}
function ConflictFacts({ record }: { record: InventoryRecord }) {
  const { t } = useTranslation();
  return (
    <Card title={t("inventory.section.currentRecord")}>
      <p>
        {t("inventory.field.revision")}: {record.revision}
      </p>
      <InventoryFacts record={record} />
    </Card>
  );
}
function fieldsOf(form: ReturnType<typeof useInventoryForm>, busy: boolean) {
  return {
    values: form.values,
    previous: form.reviewed,
    setValue: form.setValue,
    disabled: busy || form.failure?.uncertain === true,
  };
}
function SubmitAction({
  form,
  busy,
  record,
  kind,
  onCancel,
}: Props & { form: ReturnType<typeof useInventoryForm>; busy: boolean }) {
  const { t } = useTranslation();
  const submit = <SubmitButton form={form} busy={busy} record={record} kind={kind} />;
  if (!onCancel) return <FormActions>{submit}</FormActions>;
  return (
    <DialogFooter>
      <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
        {t("common.actions.cancel")}
      </Button>
      {submit}
    </DialogFooter>
  );
}

function SubmitButton({
  form,
  busy,
  record,
  kind,
}: Pick<PageFormProps, "form" | "busy" | "record" | "kind">) {
  const { t } = useTranslation();
  const key = record
    ? "inventory.action.save"
    : kind === "lots"
      ? "inventory.action.draft"
      : "inventory.action.create";
  const disabled = busy || form.cooling || form.failure?.conflict || form.failure?.uncertain;
  return (
    <Button type="submit" loading={form.isBusy} aria-disabled={disabled}>
      {t(key)}
    </Button>
  );
}
