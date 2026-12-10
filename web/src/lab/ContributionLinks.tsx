import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { TextField } from "../forms/TextField";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import { useToast } from "../ui/toast-context";
import type { LabScope } from "./lab-query";
import {
  contributionLinksOptions,
  contributionUrl,
  type ContributionLinkRow,
} from "./public-counting-query";
import { PublicWriteForm } from "./PublicWriteForm";
import { ReasonedVoidButton } from "./ReasonedVoidButton";
import { usePublicWrite } from "./use-public-write";

/** The full link is shown once, right after creating it; the server keeps only its hash. */
function CreatedLink({ url }: { url: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const copy = () => {
    void navigator.clipboard.writeText(url).then(() => {
      showToast({ message: t("publicCounting.admin.copied"), tone: "success" });
    });
  };
  return (
    <InlineNotice
      tone="warning"
      action={
        <Button variant="secondary" size="sm" onClick={copy}>
          {t("publicCounting.admin.copy")}
        </Button>
      }
    >
      <p>{t("publicCounting.admin.created")}</p>
      <p className="font-mono break-all select-all">{url}</p>
    </InlineNotice>
  );
}

function useCreateLink(scope: LabScope) {
  const [values, setValues] = useState({ label: "", expires: "", max: "" });
  const [created, setCreated] = useState<string>();
  const create = usePublicWrite(async () =>
    unwrap(
      await scope.client.POST("/api/v1/public-counting/links/", {
        body: {
          label: values.label,
          // The link lasts until the end of the chosen day in the browser's time zone.
          expires_at: new Date(`${values.expires}T23:59:59`).toISOString(),
          ...(values.max ? { max_submissions: Number(values.max) } : {}),
        },
      }),
    ),
  );
  const submit = () => {
    setCreated(undefined);
    create.mutate(undefined, {
      onSuccess: (link) => {
        setCreated(contributionUrl(scope.identity.organizationSlug, link.token));
      },
    });
  };
  const set = (key: keyof typeof values) => (value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
  };
  return { values, set, created, create, submit };
}

function LinkFields({ form }: { form: ReturnType<typeof useCreateLink> }) {
  const { t } = useTranslation();
  const id = useId();
  const field = (key: "label" | "expires" | "max", label: string, extra: object) => (
    <TextField
      id={`${id}-${key}`}
      label={label}
      value={form.values[key]}
      onChange={(event) => {
        form.set(key)(event.target.value);
      }}
      {...extra}
    />
  );
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {field("label", t("publicCounting.admin.label"), { maxLength: 120 })}
      {field("expires", t("publicCounting.admin.expires"), { type: "date", required: true })}
      {field("max", t("publicCounting.admin.maxSubmissions"), {
        type: "number",
        min: 1,
        max: 10000,
      })}
    </div>
  );
}

function CreateLink({ scope }: { scope: LabScope }) {
  const { t } = useTranslation();
  const form = useCreateLink(scope);
  return (
    <PublicWriteForm
      submitLabel={t("publicCounting.admin.create")}
      isPending={form.create.isPending}
      error={form.create.error}
      onSubmit={form.submit}
    >
      <LinkFields form={form} />
      {form.created && <CreatedLink url={form.created} />}
    </PublicWriteForm>
  );
}

function linkState(link: ContributionLinkRow) {
  if (link.revoked_at) return "publicCounting.admin.revoked" as const;
  return new Date(link.expires_at) <= new Date()
    ? ("publicCounting.admin.expired" as const)
    : ("publicCounting.admin.active" as const);
}

function LinkRow({ scope, link }: { scope: LabScope; link: ContributionLinkRow }) {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  return (
    <tr className="border-t border-line">
      <td className="py-2">
        <span className="font-mono">{link.code}</span> {link.label}
      </td>
      <td className="py-2">{formatDateTime(link.expires_at)}</td>
      <td className="py-2 text-end tabular-nums">
        {link.submission_count} / {link.max_submissions}
      </td>
      <td className="py-2">{t(linkState(link))}</td>
      <td className="py-2 text-end">
        {!link.revoked_at && (
          <ReasonedVoidButton
            label={t("publicCounting.admin.revoke")}
            record={link.code}
            post={(choice) =>
              scope.client.POST("/api/v1/public-counting/links/{id}/revoke/", {
                params: { path: { id: link.id } },
                body: { reason_code: choice.reasonCode, reason: choice.reason },
              })
            }
          />
        )}
      </td>
    </tr>
  );
}

const HEADERS = [
  ["publicCounting.list.link", "text-start"],
  ["publicCounting.admin.expires", "text-start"],
  ["publicCounting.admin.received", "text-end"],
  ["publicCounting.list.status", "text-start"],
  ["publicCounting.admin.revoke", "text-end"],
] as const;

function LinkList({ scope }: { scope: LabScope }) {
  const { t } = useTranslation();
  // shortcut: first page (25 newest links) only; add paging if an organization keeps more.
  const links = useQuery(contributionLinksOptions(scope, 1));
  return (
    <table className="w-full text-label">
      <caption className="sr-only">{t("publicCounting.admin.links")}</caption>
      <thead>
        <tr className="text-ink-2">
          {HEADERS.map(([key, align]) => (
            <th key={key} scope="col" className={`py-2 font-medium ${align}`}>
              {t(key)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(links.data?.results ?? []).map((link) => (
          <LinkRow key={link.id} scope={scope} link={link} />
        ))}
      </tbody>
    </table>
  );
}

export function ContributionLinks({ scope }: { scope: LabScope }) {
  return (
    <div className="flex flex-col gap-5">
      <CreateLink scope={scope} />
      <LinkList scope={scope} />
    </div>
  );
}
