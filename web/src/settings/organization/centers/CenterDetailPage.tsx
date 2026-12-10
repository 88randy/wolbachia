import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../../../components/kit/FactList";
import { RecordPage } from "../../../components/kit/RecordPage";
import { Section } from "../../../components/kit/Section";
import { StatusBadge } from "../../../components/kit/StatusBadge";
import { useBreadcrumbLabel } from "../../../shell/breadcrumb-labels";
import { EmptyState } from "../../../ui/EmptyState";
import { ErrorState } from "../../../ui/ErrorState";
import { PendingState } from "../../../states/PendingState";
import { CENTERS_PATH, centerDetailOptions } from "./centers-api";
import type { CenterRow } from "./centers-api";
import { CenterHeaderActions } from "./CenterHeaderActions";
import { useCenterCounts, useCenterFacts } from "./use-center-facts";
import { MapViewSection } from "./MapViewSection";
import { useCentersScope } from "./use-centers-scope";

function CenterBelongings({ center }: { center: CenterRow }) {
  const { t } = useTranslation();
  const people = {
    id: "people",
    label: t("centersAdmin.detail.people"),
    value: (
      <Link to="/settings/users" className="text-action underline-offset-2 hover:underline">
        {t("centersAdmin.detail.peopleLink")}
      </Link>
    ),
  };
  return (
    <Section title={t("centersAdmin.detail.belongs")}>
      <FactList facts={[...useCenterCounts(center), people]} />
    </Section>
  );
}

function CenterRecord({ center }: { center: CenterRow }) {
  const { t } = useTranslation();
  return (
    <RecordPage
      kind={t("centersAdmin.detail.kind")}
      code={center.code}
      status={<StatusBadge domain="center" state={center.is_active ? "active" : "inactive"} />}
      subtitle={center.name}
      actions={<CenterHeaderActions center={center} />}
      rail={
        <Section title={t("centersAdmin.detail.data")}>
          <FactList facts={useCenterFacts(center)} />
        </Section>
      }
    >
      <CenterBelongings center={center} />
      <MapViewSection center={center.id} />
    </RecordPage>
  );
}

/** Settings → Organización → Centros → one center: what belongs to it, and its facts. */
export function CenterDetailPage({ code }: { code: string }) {
  const { t } = useTranslation();
  const query = useQuery(centerDetailOptions(useCentersScope(), code));
  const center = query.data;
  useBreadcrumbLabel(`${CENTERS_PATH}/${code}`, center?.name);
  if (query.isPending) return <PendingState />;
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!center) return <EmptyState kind="noData" message={t("centersAdmin.detail.notFound")} />;
  return <CenterRecord center={center} />;
}
