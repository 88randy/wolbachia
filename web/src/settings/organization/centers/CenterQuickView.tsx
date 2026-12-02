import { useTranslation } from "react-i18next";
import { FactList } from "../../../components/kit/FactList";
import { OpenRecordLink } from "../../../components/kit/OpenRecordLink";
import { QuickViewRows } from "../../../components/kit/QuickViewRows";
import { StatusBadge } from "../../../components/kit/StatusBadge";
import type { CenterRow } from "./centers-api";
import { useCenterCounts, useCenterFacts } from "./use-center-facts";

function CenterPeekFacts({ center }: { center: CenterRow }) {
  return <FactList facts={[...useCenterFacts(center), ...useCenterCounts(center)]} />;
}

/** Centers list quick view: the row's facts and counts; the full record is one click away. */
export function CenterQuickView({ rows, isLoading }: { rows?: CenterRow[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <QuickViewRows
      kind={t("centersAdmin.detail.kind")}
      rows={rows}
      codeOf={(row) => row.code}
      isLoading={isLoading}
    >
      {(center) => ({
        status: <StatusBadge domain="center" state={center.is_active ? "active" : "inactive"} />,
        description: center.name,
        content: <CenterPeekFacts center={center} />,
        actions: (
          <OpenRecordLink
            link={{ to: "/settings/organization/centers/$code", params: { code: center.code } }}
          />
        ),
      })}
    </QuickViewRows>
  );
}
