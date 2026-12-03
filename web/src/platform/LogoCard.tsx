import { unwrap } from "@wolbachia/api-client";
import { ImageUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { prepareLogo } from "../settings/organization/branding";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { usePlatformAction, usePlatformScope } from "./use-platform";

/** The validated PNG served by the platform endpoint, as an object URL. */
function useLogoPreview(slug: string, version: string, hasLogo: boolean): string | null {
  const { client } = usePlatformScope();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!hasLogo) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    void client
      .GET("/api/v1/platform/organizations/{slug}/logo/", {
        params: { path: { slug } },
        parseAs: "blob",
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (data instanceof Blob && data.type === "image/png") {
          objectUrl = URL.createObjectURL(data);
          setUrl(objectUrl);
        }
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [client, slug, version, hasLogo]);
  return hasLogo ? url : null;
}

function useLogoUpload(slug: string) {
  const { client } = usePlatformScope();
  return usePlatformAction({
    successKey: "platform.toast.logoUploaded",
    run: async (file: File, signal) =>
      unwrap(
        await client.POST("/api/v1/platform/organizations/{slug}/logo/", {
          params: { path: { slug } },
          body: { logo: file.name },
          bodySerializer: () => {
            const form = new FormData();
            form.set("logo", file);
            return form;
          },
          signal,
        }),
      ),
  });
}

type LogoUpload = ReturnType<typeof useLogoUpload>;

/** The hidden file input: a PNG is prepared in the browser, then uploaded. */
function LogoInput(props: {
  input: RefObject<HTMLInputElement | null>;
  upload: LogoUpload;
  onInvalid: (invalid: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <input
      ref={props.input}
      type="file"
      accept="image/png"
      className="sr-only"
      aria-label={t("platform.field.logo")}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        props.onInvalid(false);
        void prepareLogo(file)
          .then((png) => {
            props.upload.submit(png);
          })
          .catch(() => {
            props.onInvalid(true);
          });
      }}
    />
  );
}

function LogoPreview({ preview }: { preview: string | null }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface-muted p-3">
      {preview ? (
        <img
          src={preview}
          alt={t("platform.detail.logo")}
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        <span className="text-center text-caption text-ink-2">{t("platform.detail.noLogo")}</span>
      )}
    </div>
  );
}

function LogoButton(props: {
  input: RefObject<HTMLInputElement | null>;
  isBusy: boolean;
  isPrimary: boolean;
  hasLogo: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Button
      size="sm"
      variant={props.isPrimary ? "primary" : "secondary"}
      leadingIcon={<ImageUp aria-hidden="true" />}
      loading={props.isBusy}
      onClick={() => props.input.current?.click()}
    >
      {t(props.hasLogo ? "platform.action.changeLogo" : "platform.action.uploadLogo")}
    </Button>
  );
}

function useLogoCard(organization: PlatformOrganizationDetail, highlight: boolean) {
  const input = useRef<HTMLInputElement>(null);
  const [isInvalid, setIsInvalid] = useState(false);
  const upload = useLogoUpload(organization.slug);
  const version =
    organization.history.find((entry) => entry.action === "organization.logo_upload")?.created_at ??
    "";
  const preview = useLogoPreview(organization.slug, version, organization.has_logo);
  useEffect(() => {
    if (highlight) input.current?.closest("section")?.scrollIntoView({ block: "center" });
  }, [highlight]);
  return { input, isInvalid, setIsInvalid, upload, preview };
}

/** The logo card of the organization record (rail): preview, rules and the upload button. */
export function LogoCard(props: { organization: PlatformOrganizationDetail; highlight: boolean }) {
  const { organization, highlight } = props;
  const { t } = useTranslation();
  const { input, isInvalid, setIsInvalid, upload, preview } = useLogoCard(organization, highlight);
  return (
    <Section
      title={t("platform.detail.logo")}
      description={t("platform.logo.description")}
      actions={
        <LogoButton
          input={input}
          isBusy={upload.isBusy}
          isPrimary={highlight && !organization.has_logo}
          hasLogo={organization.has_logo}
        />
      }
    >
      <LogoInput input={input} upload={upload} onInvalid={setIsInvalid} />
      <div className="flex flex-col gap-3">
        <LogoPreview preview={preview} />
        {(isInvalid || upload.hasFailed) && (
          <InlineNotice tone="critical">{t("platform.logo.invalid")}</InlineNotice>
        )}
      </div>
    </Section>
  );
}
