import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { ApiError } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { CheckCircle2, ImagePlus, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { AnnotationFilePicker } from "../lab/AnnotationFilePicker";
import { chooseAnnotationPhoto } from "../lab/annotation-photo-file";
import { PortalError, PortalLoading } from "../portal/PortalStates";
import { formatFileSize } from "../releases/permit-document";
import { useDocumentTitle } from "../shell/use-document-title";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import { ScrollRegion } from "../ui/ScrollRegion";
import { StateFrame } from "../ui/StateFrame";
import { ContributeEditor } from "./ContributeEditor";
import { CONTRIBUTE_PAGE, fetchContributionPage, readContributionToken } from "./contribute-api";
import {
  useContribution,
  type ContributionModel,
  type ContributionPhoto,
} from "./use-contribution";

type Page = Schemas["ContributionPage"];

function Unavailable() {
  const { t } = useTranslation();
  return (
    <StateFrame icon={Lock} message={t("publicCounting.public.unavailableTitle")}>
      <p className="m-0 max-w-md text-label text-ink-2">
        {t("publicCounting.public.unavailableBody")}
      </p>
    </StateFrame>
  );
}

function Licence({ page, model }: { page: Page; model: ContributionModel }) {
  const { t } = useTranslation();
  const title = t("publicCounting.public.licenceTitle", { version: page.licence.version });
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="m-0 text-sm font-semibold">{title}</h2>
      <ScrollRegion
        label={title}
        className="max-h-48 overflow-auto rounded-xl border border-line bg-surface px-4 py-3 text-label whitespace-pre-line"
      >
        {page.licence.body}
      </ScrollRegion>
      <label className="flex min-h-6 items-start gap-2.5 text-label">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-action"
          checked={model.accepted}
          disabled={model.phase === "sending"}
          onChange={(event) => {
            model.setAccepted(event.target.checked);
          }}
        />
        {t("publicCounting.public.accept")}
      </label>
    </section>
  );
}

function PhotoChoice({ page, model }: { page: Page; model: ContributionModel }) {
  const { t, i18n } = useTranslation();
  const hintId = useId();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <AnnotationFilePicker
        isBusy={model.phase === "uploading"}
        descriptionId={hintId}
        inputLabel={t("publicCounting.public.chooseLabel")}
        label={t("publicCounting.public.choose")}
        icon={<ImagePlus aria-hidden="true" />}
        onChoose={(file) => {
          if (!file) return;
          void chooseAnnotationPhoto([file]).then((choice) => {
            if (choice.file) void model.choose(choice.file);
            else model.setFailure({ key: choice.error, params: {} });
          });
        }}
      />
      <p id={hintId} className="m-0 text-label text-ink-2">
        {model.phase === "uploading"
          ? t("publicCounting.public.uploading")
          : t("publicCounting.public.chooseHint", {
              max: formatFileSize(page.limits.max_bytes, i18n.language),
            })}
      </p>
    </div>
  );
}

function Thanks({ model }: { model: ContributionModel }) {
  const { t } = useTranslation();
  return (
    <StateFrame icon={CheckCircle2} message={t("publicCounting.public.thanksTitle")}>
      <p className="m-0 text-label text-ink-2" role="status">
        {t("publicCounting.public.thanksBody", {
          reference: model.result?.public_id.slice(0, 8) ?? "",
        })}
      </p>
      <Button variant="secondary" onClick={model.restart}>
        {t("publicCounting.public.another")}
      </Button>
    </StateFrame>
  );
}

function MarkedPhoto({ model, photo }: { model: ContributionModel; photo: ContributionPhoto }) {
  const { t } = useTranslation();
  const boxes = model.marks.marks.filter((mark) => mark.kind === "box").length;
  const points = model.marks.marks.length - boxes;
  return (
    <>
      <ContributeEditor model={model} photo={photo} />
      <p className="m-0 text-label text-ink-2" aria-live="polite">
        {t("publicCounting.public.marks", { boxes, points })} {t("publicCounting.public.noEggs")}
      </p>
    </>
  );
}

function SendActions({ model }: { model: ContributionModel }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-3">
      <Button
        aria-disabled={model.phase === "sending"}
        onClick={() => {
          if (model.phase === "edit") void model.send();
        }}
      >
        {t("publicCounting.public.submit")}
      </Button>
      <Button variant="secondary" onClick={model.restart}>
        {t("publicCounting.public.another")}
      </Button>
    </div>
  );
}

function Workspace({ page, model }: { page: Page; model: ContributionModel }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-5">
      {model.photo ? (
        <MarkedPhoto model={model} photo={model.photo} />
      ) : (
        <PhotoChoice page={page} model={model} />
      )}
      {model.failure && (
        <div role="alert">
          <InlineNotice tone="critical">{t(model.failure.key, model.failure.params)}</InlineNotice>
        </div>
      )}
      <Licence page={page} model={model} />
      {model.photo && <SendActions model={model} />}
    </div>
  );
}
function Ready(props: { page: Page; slug: string; token: string; refetch: () => void }) {
  const { t } = useTranslation();
  const model = useContribution({
    slug: props.slug,
    token: props.token,
    licenceVersion: props.page.licence.version,
    onLicenceOutdated: props.refetch,
  });
  if (model.failure?.key === "publicCounting.public.unavailableTitle") return <Unavailable />;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-xl font-semibold">{t("publicCounting.public.title")}</h1>
        <p className="m-0 max-w-3xl text-sm text-ink-2">
          {t("publicCounting.public.intro", { organization: props.page.organization.name })}
        </p>
      </header>
      <InlineNotice tone="warning">{t("publicCounting.public.privacy")}</InlineNotice>
      {model.phase === "done" ? (
        <Thanks model={model} />
      ) : (
        <Workspace page={props.page} model={model} />
      )}
    </div>
  );
}

function ContributeBody({ slug, token }: { slug: string; token: string }) {
  const client = useApiClient();
  const { i18n } = useTranslation();
  const locale = i18n.language.startsWith("en") ? "en" : "es-MX";
  const page = useQuery({
    // The token never enters the cache key or any URL the browser sends.
    queryKey: [CONTRIBUTE_PAGE, slug, locale],
    enabled: token !== "",
    retry: false,
    queryFn: ({ signal }) => fetchContributionPage(client, { slug, token, locale, signal }),
  });
  useDocumentTitle(page.data?.organization.name ?? "");
  if (token === "") return <Unavailable />;
  if (page.isPending) return <PortalLoading />;
  if (page.isError)
    return page.error instanceof ApiError && page.error.status === 404 ? (
      <Unavailable />
    ) : (
      <PortalError onRetry={() => void page.refetch()} />
    );
  return <Ready page={page.data} slug={slug} token={token} refetch={() => void page.refetch()} />;
}

/** Public contributor page (#458): own layout, no session; the token comes from `#t=`. */
export function ContributePage() {
  const { t } = useTranslation();
  const { orgSlug } = useParams({ strict: false });
  const token = readContributionToken(window.location.hash);
  return (
    <div className="flex min-h-screen flex-col bg-background text-ink">
      <a
        href="#contribute-main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2"
      >
        {t("shell.a11y.skipToContent")}
      </a>
      <header className="border-b border-line bg-surface">
        <p className="m-0 mx-auto w-full max-w-6xl px-6 py-4 text-sm font-semibold">
          {t("publicCounting.public.brand")}
        </p>
      </header>
      <main id="contribute-main" className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <ContributeBody slug={orgSlug ?? ""} token={token} />
      </main>
    </div>
  );
}
