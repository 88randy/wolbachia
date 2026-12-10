import { ApiError, unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";

export const CONTRIBUTE_PAGE = "/api/v1/contribute/{org_slug}/";
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** The link token lives only in the URL fragment (`#t=`), never in a path or query (#458). */
export function readContributionToken(hash: string): string {
  const value = new URLSearchParams(hash.replace(/^#/, "")).get("t") ?? "";
  return TOKEN.test(value) ? value : "";
}

function link(slug: string, token: string) {
  return { path: { org_slug: slug }, header: { "X-Contribution-Token": token } };
}

export async function fetchContributionPage(
  client: ApiClient,
  input: { slug: string; token: string; locale: string; signal: AbortSignal },
) {
  const params = { ...link(input.slug, input.token), query: { locale: input.locale } };
  return unwrap(await client.GET(CONTRIBUTE_PAGE, { params, signal: input.signal }));
}

/** One raw-body POST: the server sniffs, re-encodes without metadata and keeps only that copy. */
export async function uploadContributionPhoto(
  client: ApiClient,
  input: { slug: string; token: string; file: File },
) {
  return unwrap(
    await client.POST("/api/v1/contribute/{org_slug}/uploads/", {
      params: link(input.slug, input.token),
      headers: { "Content-Type": input.file.type },
      body: "",
      bodySerializer: () => input.file,
      redirect: "error",
    }),
  );
}

export async function submitContribution(
  client: ApiClient,
  input: { slug: string; token: string; body: Schemas["PublicSubmissionInputRequest"] },
) {
  return unwrap(
    await client.POST("/api/v1/contribute/{org_slug}/submissions/", {
      params: link(input.slug, input.token),
      body: input.body,
    }),
  );
}

export interface ContributionFailure {
  key: MessageKey;
  params: Record<string, unknown>;
  unavailable?: boolean;
  outdatedVersion?: string;
}

const FAILURES: Record<string, MessageKey> = {
  contribution_quota_exceeded: "publicCounting.public.quota",
  contribution_review_backlog: "publicCounting.public.backlog",
  contribution_licence_not_accepted: "publicCounting.public.acceptRequired",
  lab_annotation_out_of_bounds: "publicCounting.public.marksInvalid",
  throttled: "errors.api.rateLimited",
};

function outdatedLicence(error: ApiError): ContributionFailure {
  const version = error.envelope?.fields?.licence_version?.[0]?.params.version;
  const text = typeof version === "string" ? version : "";
  return {
    key: "publicCounting.public.licenceOutdated",
    params: { version: text },
    outdatedVersion: text,
  };
}

function codedFailure(error: ApiError): ContributionFailure {
  const field = Object.values(error.envelope?.fields ?? {}).flat()[0];
  const code = field?.code ?? error.code;
  return { key: FAILURES[code] ?? "publicCounting.public.failed", params: field?.params ?? {} };
}

/** Codes to copy; an unknown code falls back to a generic retry message, never raw text. */
export function contributionFailure(error: unknown): ContributionFailure {
  if (!(error instanceof ApiError)) return { key: "publicCounting.public.failed", params: {} };
  if (error.code === "contribution_link_unavailable")
    return { key: "publicCounting.public.unavailableTitle", params: {}, unavailable: true };
  if (error.code === "contribution_licence_outdated") return outdatedLicence(error);
  return codedFailure(error);
}
