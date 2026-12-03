import { unwrap } from "@wolbachia/api-client";
import { Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { useMe } from "../../session/use-me";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { Switch } from "../../ui/Switch";
import { useToast } from "../../ui/toast-context";
import type { PortalSettings } from "../reg-queries";
import { useRegAction } from "../use-reg-action";
import { useRegScope } from "../use-reg-list";

export const PORTAL_INDICATORS = [
  "releases_total",
  "quadrants_covered",
  "readings_total",
  "egg_positivity",
  "releases_by_week",
  "coverage",
] as const;

function usePortalForm(initial: PortalSettings) {
  const { client } = useRegScope();
  const [enabled, setEnabled] = useState(initial.enabled ?? false);
  const [indicators, setIndicators] = useState<readonly string[]>(initial.indicators);
  const action = useRegAction({
    successKey: "regulatory.common.saved",
    run: async (_input: null, signal) =>
      unwrap(
        await client.PUT("/api/v1/portal-settings/update/", {
          body: {
            enabled,
            indicators: PORTAL_INDICATORS.filter((code) => indicators.includes(code)),
          },
          signal,
        }),
      ),
  });
  const toggle = (code: string, isOn: boolean) => {
    setIndicators((current) =>
      isOn ? [...current, code] : current.filter((item) => item !== code),
    );
  };
  const needsIndicator = enabled && indicators.length === 0;
  return { enabled, setEnabled, indicators, toggle, action, needsIndicator };
}

type PortalForm = ReturnType<typeof usePortalForm>;

function IndicatorChoices({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 p-0 text-label font-semibold text-ink">
        {t("regulatory.portal.indicators")}
      </legend>
      {/* Six short choices in two columns, not one tall list. */}
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {PORTAL_INDICATORS.map((code) => (
          <label key={code} className="flex items-center gap-2.5 text-label text-ink">
            <input
              type="checkbox"
              checked={form.indicators.includes(code)}
              onChange={(event) => {
                form.toggle(code, event.target.checked);
              }}
            />
            {t(`regulatory.portal.indicator.${code}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function IndicatorsSection({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <FormSection
      title={t("regulatory.portal.enabled")}
      description={t("regulatory.portal.enabledHint")}
    >
      <div className="flex flex-col gap-4">
        <Switch
          label={t("regulatory.portal.enabled")}
          isOn={form.enabled}
          onChange={form.setEnabled}
        />
        <IndicatorChoices form={form} />
      </div>
    </FormSection>
  );
}

function PortalOpenLink({ slug }: { slug: string }) {
  const { t } = useTranslation();
  return (
    <a
      href={`/portal/${slug}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-10 items-center gap-2 text-label font-semibold text-action"
    >
      <ExternalLink aria-hidden="true" className="size-4" />
      {t("regulatory.portal.open")}
    </a>
  );
}

function AddressSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const slug = useMe().organization?.slug ?? "";
  const address = `${window.location.origin}/portal/${slug}`;
  const copy = () => {
    void navigator.clipboard.writeText(address).then(() => {
      showToast({ message: t("regulatory.portal.copied"), tone: "success" });
    });
  };
  return (
    <FormSection title={t("regulatory.portal.address")}>
      <div className="flex flex-wrap items-center gap-3">
        <code className="rounded-lg bg-surface-muted px-3 py-2 text-label break-all text-ink">
          {address}
        </code>
        <Button variant="secondary" leadingIcon={<Copy aria-hidden="true" />} onClick={copy}>
          {t("regulatory.portal.copy")}
        </Button>
        <PortalOpenLink slug={slug} />
      </div>
    </FormSection>
  );
}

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

function PortalNotices({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <>
      {form.needsIndicator && (
        <InlineNotice tone="warning">{t("regulatory.portal.needIndicator")}</InlineNotice>
      )}
      {form.action.hasFailed && (
        <InlineNotice tone="critical">{t("regulatory.common.failed")}</InlineNotice>
      )}
    </>
  );
}

/** Switch of the public portal and the indicators it shows (aggregates only, always). */
export function PortalSettingsForm({ initial }: { initial: PortalSettings }) {
  const { t } = useTranslation();
  const form = usePortalForm(initial);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.needsIndicator) form.action.submit(null);
  };
  return (
    <FormLayout
      label={t("regulatory.portal.title")}
      onSubmit={submit}
      notices={
        form.needsIndicator || form.action.hasFailed ? <PortalNotices form={form} /> : undefined
      }
      footer={<PortalFooter form={form} />}
    >
      <IndicatorsSection form={form} />
      <AddressSection />
    </FormLayout>
  );
}
