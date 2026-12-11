import { useOrganizationSeed } from "./use-organization-seed";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { useSessionIdentity } from "../../session/use-session-identity";
import { useDocumentTitle } from "../../shell/use-document-title";
import { organizationOptions } from "./use-w-03";
import { OrganizationForm } from "./OrganizationForm";
import { OrganizationCurrency } from "./OrganizationCurrency";
import { PendingState } from "../../states/PendingState";
import { ErrorState } from "../../ui/ErrorState";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { NoticeVersionsSection } from "../../privacy-notice/admin/NoticeVersionsSection";
import { MapViewSection } from "./centers/MapViewSection";
export function OrganizationScreen() {
  const { t } = useTranslation();
  useDocumentTitle(t("orgAdmin.organization.title"));
  const query = useQuery(
    organizationOptions({ client: useApiClient(), identity: useSessionIdentity() }),
  );
  const seed = useOrganizationSeed(query.data);
  return (
    <PageShell>
      <PageHeader title={t("orgAdmin.organization.title")} />
      {query.isPending && <PendingState />}
      {query.isError && (
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
        />
      )}
      {seed && <OrganizationForm initial={seed} />}
      <MapViewSection center={null} />
      {query.data && <OrganizationCurrency organization={query.data} />}
      <NoticeVersionsSection />
    </PageShell>
  );
}
