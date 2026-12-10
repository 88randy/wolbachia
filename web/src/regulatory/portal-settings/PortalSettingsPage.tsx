import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useDocumentTitle } from "../../shell/use-document-title";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { portalSettingsOptions } from "../reg-queries";
import type { PortalConfiguration } from "../reg-queries";
import { useRegScope } from "../use-reg-list";
import { PortalHistory } from "./PortalHistory";
import { PortalPreview } from "./PortalPreview";
import { PortalSettingsForm } from "./PortalSettingsForm";

/** Who saved the version in force and when; a never-saved portal says so. */
function RevisionNote({ config }: { config: PortalConfiguration }) {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  if (config.revision === 0 || config.created_at === null)
    return <p className="m-0 text-label text-ink-2">{t("regulatory.portal.neverConfigured")}</p>;
  return (
    <p className="m-0 text-label text-ink-2">
      {t("regulatory.portal.revision", {
        revision: config.revision,
        author: config.author_name ?? t("regulatory.portal.history.migrated"),
        when: formatDateTime(config.created_at),
      })}
    </p>
  );
}

/** The form is keyed by the revision, so a save or a reload starts it from the version in force. */
function PortalSettingsContent(props: { config: PortalConfiguration; onReload: () => void }) {
  const { config, onReload } = props;
  return (
    <>
      <RevisionNote config={config} />
      <PortalSettingsForm key={config.revision} initial={config} onReload={onReload} />
      <PortalPreview revision={config.revision} />
      <PortalHistory />
    </>
  );
}

/** REG-06: the admin of the public portal. */
export function PortalSettingsPage() {
  const { t } = useTranslation();
  const scope = useRegScope();
  useDocumentTitle(t("regulatory.portal.title"));
  const query = useQuery({ ...portalSettingsOptions(scope), enabled: scope.identity.isSettled });
  return (
    <PageShell>
      <PageHeader
        title={t("regulatory.portal.title")}
        description={t("regulatory.portal.description")}
      />
      {query.data ? (
        <PortalSettingsContent config={query.data} onReload={() => void query.refetch()} />
      ) : query.isError ? (
        <ErrorState message={t("regulatory.common.error")} onRetry={() => void query.refetch()} />
      ) : (
        <CardSkeleton />
      )}
    </PageShell>
  );
}
