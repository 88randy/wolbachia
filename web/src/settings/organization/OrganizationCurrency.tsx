import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { FormSheet, useFormSheetClose, useFormSheetDirty } from "../../components/kit/FormSheet";
import { Section } from "../../components/kit/Section";
import { TextField } from "../../forms/TextField";
import { useMe } from "../../session/use-me";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { ORGANIZATION_UPDATE } from "./permissions";
import { useCurrencyChange } from "./use-currency-change";
import type { CurrencyChangeForm } from "./use-currency-change";
import type { Organization } from "./use-w-03";

function CurrencyFields({ form }: { form: CurrencyChangeForm }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <TextField
        id="organization-currency"
        label={t("orgAdmin.currency.code")}
        value={form.currency}
        error={form.currencyError}
        required
        maxLength={3}
        onChange={(event) => {
          form.setCurrency(event.currentTarget.value);
        }}
      />
      <TextField
        id="organization-currency-reason"
        label={t("orgAdmin.currency.reason")}
        hint={t("orgAdmin.currency.reasonHint")}
        value={form.reason}
        error={form.reasonError}
        required
        maxLength={500}
        onChange={(event) => {
          form.setReason(event.currentTarget.value);
        }}
      />
    </div>
  );
}

function CurrencyFooter({ form, onCancel }: { form: CurrencyChangeForm; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <FormFooter>
      <Button variant="secondary" onClick={onCancel}>
        {t("common.actions.cancel")}
      </Button>
      <Button type="submit" loading={form.isPending}>
        {t("orgAdmin.currency.change")}
      </Button>
    </FormFooter>
  );
}

interface FormProps {
  organization: Organization;
  onClose: () => void;
}

function CurrencyForm({ organization, onClose }: FormProps) {
  const { t } = useTranslation();
  const form = useCurrencyChange(organization, onClose);
  useFormSheetDirty(form.currency !== "" || form.reason !== "");
  const close = useFormSheetClose(onClose);
  const notice = form.formError && <InlineNotice tone="critical">{form.formError}</InlineNotice>;
  return (
    <FormLayout
      label={t("orgAdmin.currency.change")}
      surface="plain"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
      notices={notice || undefined}
      footer={<CurrencyFooter form={form} onCancel={close} />}
    >
      <FormSection title={t("orgAdmin.currency.change")}>
        <CurrencyFields form={form} />
      </FormSection>
    </FormLayout>
  );
}

function CurrencySheet({ organization }: { organization: Organization }) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  return (
    <FormSheet
      trigger={<Button variant="secondary">{t("orgAdmin.currency.change")}</Button>}
      title={t("orgAdmin.currency.change")}
      description={t("orgAdmin.currency.hint")}
      open={isOpen}
      onOpenChange={setOpen}
    >
      {isOpen && (
        <CurrencyForm
          organization={organization}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </FormSheet>
  );
}

/** W68 currency card: the current ISO 4217 code and, for admins, a logged change with reason. */
export function OrganizationCurrency({ organization }: { organization: Organization }) {
  const { t } = useTranslation();
  const canEdit = useMe().permissions.includes(ORGANIZATION_UPDATE);
  return (
    <Section
      title={t("orgAdmin.currency.title")}
      description={t("orgAdmin.currency.hint")}
      actions={canEdit ? <CurrencySheet organization={organization} /> : undefined}
    >
      <FactList
        facts={[
          { id: "currency", label: t("orgAdmin.currency.current"), value: organization.currency },
        ]}
      />
    </Section>
  );
}
