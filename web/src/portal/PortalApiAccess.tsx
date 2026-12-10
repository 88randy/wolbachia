import { ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { PortalSnippet } from "./PortalSnippet";

const BASE = "/api/v1/institution/<indicator>/";

function exampleResponse(policy: string) {
  return JSON.stringify(
    {
      cutoff: "2026-11-30T12:00:00Z",
      values: { releases_total: 1234 },
      suppressed: { releases_total: false },
      suppression_policy_version: policy,
    },
    null,
    2,
  );
}

function ApiFacts({ indicators }: { indicators: readonly string[] }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="m-0 text-label text-ink">
        <span className="font-semibold">{t("portal.api.base")}: </span>
        <code>{BASE}</code>
      </p>
      <p className="m-0 text-label text-ink">
        <span className="font-semibold">{t("portal.api.indicators")}: </span>
        <code>{indicators.join(", ")}</code>
      </p>
    </>
  );
}

function DocsLink({ href }: { href: string }) {
  const { t } = useTranslation();
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-10 items-center gap-2 text-label font-semibold text-action"
    >
      <ExternalLink aria-hidden="true" className="size-4" />
      {t("portal.api.docs")}
    </a>
  );
}

interface PortalApiAccessProps {
  indicators: readonly string[];
  policy: string;
  docsUrl: string | null;
}

/** W71 "API access": for a signed-in portal.read holder only; the key itself comes from the admin. */
export function PortalApiAccess({ indicators, policy, docsUrl }: PortalApiAccessProps) {
  const { t } = useTranslation();
  const path = BASE.replace("<indicator>", indicators[0] ?? "coverage");
  return (
    <Section title={t("portal.api.title")} description={t("portal.api.lead")}>
      <div className="flex flex-col gap-4">
        <ApiFacts indicators={indicators} />
        <PortalSnippet
          label={t("portal.api.exampleRequest")}
          code={`GET ${path}\nAuthorization: Bearer <key>`}
        />
        <PortalSnippet label={t("portal.api.exampleResponse")} code={exampleResponse(policy)} />
        {docsUrl !== null && <DocsLink href={docsUrl} />}
      </div>
    </Section>
  );
}
