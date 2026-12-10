import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PortalDownloadsContent } from "./PortalDownloadsContent";
import { PortalError, PortalLoading, PortalMissing } from "./PortalStates";
import { isPortalMissing, usePortalDownloads, usePortalHome } from "./portal-data";

/**
 * W71: the reports the organization offers, as plain download links with their period and
 * cut-off. The "API access" section is only for a visitor who holds `portal.read` (`signed_in`).
 */
export function PortalDownloads() {
  const { t } = useTranslation();
  const { orgSlug } = useParams({ strict: false });
  const slug = orgSlug ?? "";
  const query = usePortalDownloads(slug);
  const enabled = usePortalHome(slug).data?.enabled ?? [];
  if (query.isPending) return <PortalLoading />;
  if (query.isError)
    return isPortalMissing(query.error) ? (
      <PortalMissing title={t("portal.state.sectionOff")} />
    ) : (
      <PortalError onRetry={() => void query.refetch()} />
    );
  return <PortalDownloadsContent slug={slug} data={query.data} enabled={enabled} />;
}
