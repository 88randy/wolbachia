import { useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDocumentTitle } from "../shell/use-document-title";
import { PortalHeader } from "./PortalHeader";
import { PortalError, PortalLoading, PortalMissing } from "./PortalStates";
import { isPortalMissing, usePortalHome } from "./portal-data";

type Home = ReturnType<typeof usePortalHome>;

function PortalBody({ home, children }: { home: Home; children: ReactNode }) {
  if (home.isPending) return <PortalLoading />;
  if (home.isError)
    return isPortalMissing(home.error) ? (
      <PortalMissing />
    ) : (
      <PortalError onRetry={() => void home.refetch()} />
    );
  return children;
}

function PortalFooter({ home }: { home: Home }) {
  const { t } = useTranslation();
  const name = home.data?.organization.name;
  return (
    <footer className="border-t border-line bg-surface">
      <p className="m-0 mx-auto w-full max-w-6xl px-6 py-5 text-label text-ink-2">
        {t("portal.footer.privacy")}
        {name === undefined ? "" : ` ${t("portal.footer.source", { organization: name })}`}
      </p>
    </footer>
  );
}

/** Public layout of the portal: no sidebar, no login. Brand, three sections and a privacy note. */
export function PortalLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { orgSlug } = useParams({ strict: false });
  const slug = orgSlug ?? "";
  const home = usePortalHome(slug);
  useDocumentTitle(home.data?.organization.name ?? t("portal.brand"));
  return (
    <div className="flex min-h-screen flex-col bg-background text-ink">
      <a
        href="#portal-main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2"
      >
        {t("shell.a11y.skipToContent")}
      </a>
      <PortalHeader slug={slug} home={home.data} />
      <main id="portal-main" className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <PortalBody home={home}>{children}</PortalBody>
      </main>
      <PortalFooter home={home} />
    </div>
  );
}
