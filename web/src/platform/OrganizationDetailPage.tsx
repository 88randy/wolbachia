import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { ListRestart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import { PageShell } from "../components/kit/PageShell";
import { RecordPage } from "../components/kit/RecordPage";
import { Section } from "../components/kit/Section";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useBreadcrumbLabel } from "../shell/breadcrumb-labels";
import { Button } from "../ui/Button";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { LogoCard } from "./LogoCard";
import { OrganizationAdmins } from "./OrganizationAdmins";
import { OrganizationCenters } from "./OrganizationCenters";
import { SuspendDialog } from "./OrganizationDialogs";
import { OrganizationHistory } from "./OrganizationHistory";
import { platformDetailOptions } from "./platform-queries";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { usePlatformAction, usePlatformScope } from "./use-platform";
import { useOrganizationFacts } from "./use-organization-facts";

function ApplyDefaultsButton({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const { client } = usePlatformScope();
  const defaults = usePlatformAction({
    successKey: "platform.toast.defaultsApplied",
    run: async (_: undefined, signal) =>
      unwrap(
        await client.POST("/api/v1/platform/organizations/{slug}/apply-defaults/", {
          params: { path: { slug } },
          signal,
        }),
      ),
  });
  return (
    <Button
      variant="secondary"
      leadingIcon={<ListRestart aria-hidden="true" />}
      loading={defaults.isBusy}
      onClick={() => {
        defaults.submit(undefined);
      }}
    >
      {t("platform.action.applyDefaults")}
    </Button>
  );
}

interface RecordProps {
  organization: PlatformOrganizationDetail;
  highlightLogo: boolean;
}

/** The organization on the record template: facts and logo in the rail, centers and admins. */
function OrganizationRecord({ organization, highlightLogo }: RecordProps) {
  const { t } = useTranslation();
  const state = organization.is_active ? "active" : "suspended";
  return (
    <RecordPage
      kind={t("platform.detail.kind")}
      code={organization.slug}
      status={<StatusBadge domain="organization" state={state} />}
      subtitle={t("platform.detail.isolation")}
      actions={
        <>
          <ApplyDefaultsButton slug={organization.slug} />
          <SuspendDialog organization={organization} />
        </>
      }
      rail={
        <>
          <Section title={t("platform.detail.summary")}>
            <FactList facts={useOrganizationFacts(organization)} />
          </Section>
          <LogoCard organization={organization} highlight={highlightLogo} />
        </>
      }
      history={<OrganizationHistory organization={organization} />}
    >
      <OrganizationCenters organization={organization} />
      <OrganizationAdmins organization={organization} />
    </RecordPage>
  );
}

/** Platform → one organization: its record, or the loading / not-found state. */
export function OrganizationDetailPage(props: { slug: string; highlightLogo: boolean }) {
  const { t } = useTranslation();
  const scope = usePlatformScope();
  const query = useQuery({
    ...platformDetailOptions(scope, props.slug),
    enabled: scope.identity.isSettled,
  });
  useBreadcrumbLabel(`/platform/${props.slug}`, query.data?.name);
  if (query.data)
    return <OrganizationRecord organization={query.data} highlightLogo={props.highlightLogo} />;
  return (
    <PageShell>
      {query.isError ? (
        <ErrorState message={t("platform.detail.notFound")} onRetry={() => void query.refetch()} />
      ) : (
        <CardSkeleton />
      )}
    </PageShell>
  );
}
