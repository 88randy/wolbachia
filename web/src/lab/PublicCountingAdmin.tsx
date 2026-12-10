import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/kit/Section";
import { TextField } from "../forms/TextField";
import { Switch } from "../ui/Switch";
import type { LabScope } from "./lab-query";
import { ContributionLinks } from "./ContributionLinks";
import { publicSettingsOptions } from "./public-counting-query";
import { PublicWriteForm } from "./PublicWriteForm";
import { usePublicWrite } from "./use-public-write";

type Settings = Schemas["PublicCountingSettings"];

function numberField(id: string, value: string, onChange: (value: string) => void) {
  return {
    id,
    type: "number",
    min: 1,
    max: 10000,
    value,
    onChange: (event: { target: { value: string } }) => {
      onChange(event.target.value);
    },
  };
}

function SettingsForm({ scope, settings }: { scope: LabScope; settings: Settings }) {
  const { t } = useTranslation();
  const id = useId();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [quota, setQuota] = useState(String(settings.default_link_quota));
  const save = usePublicWrite(async () =>
    unwrap(
      await scope.client.PUT("/api/v1/public-counting/settings/", {
        body: { enabled, default_link_quota: Number(quota) },
      }),
    ),
  );
  return (
    <PublicWriteForm
      submitLabel={t("publicCounting.admin.saveSettings")}
      isPending={save.isPending}
      error={save.error}
      onSubmit={() => {
        save.mutate(undefined);
      }}
    >
      <Switch label={t("publicCounting.admin.switch")} isOn={enabled} onChange={setEnabled} />
      <p className="m-0 text-label text-ink-2">{t("publicCounting.admin.switchHint")}</p>
      <TextField {...numberField(id, quota, setQuota)} label={t("publicCounting.admin.quota")} />
    </PublicWriteForm>
  );
}

function LicenceText(props: {
  label: string;
  value: string;
  isRequired: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-label font-medium">
      {props.label}
      <textarea
        className="min-h-28 rounded-lg border border-line-strong bg-surface px-3 py-2 text-label font-normal"
        value={props.value}
        maxLength={20000}
        required={props.isRequired}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
    </label>
  );
}

function useLicenceForm(scope: LabScope) {
  const [version, setVersion] = useState("");
  const [es, setEs] = useState("");
  const [en, setEn] = useState("");
  const publish = usePublicWrite(async () => {
    unwrap(
      await scope.client.POST("/api/v1/public-counting/licences/", {
        body: { version, bodies: { "es-MX": es, ...(en.trim() ? { en } : {}) } },
      }),
    );
  });
  return { version, setVersion, es, setEs, en, setEn, publish };
}

function LicenceFields({ form }: { form: ReturnType<typeof useLicenceForm> }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <TextField
        id={id}
        label={t("publicCounting.admin.version")}
        value={form.version}
        maxLength={40}
        required
        onChange={(event) => {
          form.setVersion(event.target.value);
        }}
      />
      <LicenceText
        label={t("publicCounting.admin.bodyEs")}
        value={form.es}
        isRequired
        onChange={form.setEs}
      />
      <LicenceText
        label={t("publicCounting.admin.bodyEn")}
        value={form.en}
        isRequired={false}
        onChange={form.setEn}
      />
    </>
  );
}

/** No legal text ships: the organization publishes each version; older ones stay on record. */
function LicenceForm({ scope, current }: { scope: LabScope; current: string | null }) {
  const { t } = useTranslation();
  const form = useLicenceForm(scope);
  return (
    <PublicWriteForm
      submitLabel={t("publicCounting.admin.publish")}
      isPending={form.publish.isPending}
      error={form.publish.error}
      onSubmit={() => {
        form.publish.mutate(undefined);
      }}
    >
      <p className="m-0 text-label text-ink-2">
        {current === null
          ? t("publicCounting.admin.noLicence")
          : t("publicCounting.review.licence", { version: current })}
      </p>
      <LicenceFields form={form} />
    </PublicWriteForm>
  );
}

/** W75 admin part (`public_counting.manage`): switch, licence versions and links. */
export function PublicCountingAdmin({ scope }: { scope: LabScope }) {
  const { t } = useTranslation();
  const settings = useQuery(publicSettingsOptions(scope));
  if (!settings.data) return null;
  return (
    <>
      <Section title={t("publicCounting.admin.switch")}>
        <SettingsForm
          key={settings.data.updated_at ?? "new"}
          scope={scope}
          settings={settings.data}
        />
      </Section>
      <Section title={t("publicCounting.admin.licences")}>
        <LicenceForm scope={scope} current={settings.data.licence_version} />
      </Section>
      <Section title={t("publicCounting.admin.links")}>
        <ContributionLinks scope={scope} />
      </Section>
    </>
  );
}
