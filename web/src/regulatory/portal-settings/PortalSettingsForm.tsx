import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import type { PortalConfiguration } from "../reg-queries";
import { PortalAddressSection } from "./PortalAddressSection";
import { PortalDownloadsSection } from "./PortalDownloadsSection";
import { PortalIndicatorsSection } from "./PortalIndicatorsSection";
import { PortalPeriodsSection } from "./PortalPeriodsSection";
import { PortalPrivacySection } from "./PortalPrivacySection";
import { usePortalForm } from "./use-portal-form";
import type { PortalForm } from "./use-portal-form";

function PortalFooter({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <FormFooter status={t("regulatory.portal.aggregatesOnly")}>
      <Button
        type="submit"
        loading={form.action.isBusy}
        aria-disabled={form.needsIndicator || undefined}
      >
        {t("regulatory.portal.save")}
      </Button>
    </FormFooter>
  );
}

function PortalNotices({ form, onReload }: { form: PortalForm; onReload: () => void }) {
  const { t } = useTranslation();
  const hasFieldProblems = Object.keys(form.problems).length > 0;
  return (
    <>
      {form.needsIndicator && (
        <InlineNotice tone="warning">{t("regulatory.portal.needIndicator")}</InlineNotice>
      )}
      {form.hasConflict && (
        <InlineNotice
          tone="warning"
          action={
            <Button variant="secondary" onClick={onReload}>
              {t("regulatory.portal.reload")}
            </Button>
          }
        >
          {t("regulatory.portal.error.conflict")}
        </InlineNotice>
      )}
      {form.action.hasFailed && !form.hasConflict && !hasFieldProblems && (
        <InlineNotice tone="critical">{t("regulatory.common.failed")}</InlineNotice>
      )}
    </>
  );
}

/**
 * REG-06: the whole public-portal configuration of the organization. A save is a new version
 * (`expected_revision` guards against two admins overwriting each other).
 */
export function PortalSettingsForm(props: { initial: PortalConfiguration; onReload: () => void }) {
  const { t } = useTranslation();
  const form = usePortalForm(props.initial);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.needsIndicator) form.action.submit(null);
  };
  const hasNotices = form.needsIndicator || form.action.hasFailed;
  return (
    <FormLayout
      label={t("regulatory.portal.title")}
      onSubmit={submit}
      notices={hasNotices ? <PortalNotices form={form} onReload={props.onReload} /> : undefined}
      footer={<PortalFooter form={form} />}
    >
      <PortalIndicatorsSection form={form} />
      <PortalPrivacySection form={form} />
      <PortalPeriodsSection form={form} />
      <PortalDownloadsSection form={form} />
      <PortalAddressSection />
    </FormLayout>
  );
}
