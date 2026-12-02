import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import type { Fact } from "../components/kit/FactList";
import { RowQuickView } from "../components/kit/RowQuickView";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useFormatDateTime } from "../format/use-format-date-time";
import { riskAuthor, riskSourceLabel } from "./use-risk-columns";

type Risk = Schemas["Risk"];

function useRiskFacts(): (row: Risk) => Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (row) => [
    { id: "source", label: t("scheduling.risk.source"), value: riskSourceLabel(row, t) },
    { id: "protocol", label: t("scheduling.risk.protocol"), value: row.protocol || "—" },
    { id: "revision", label: t("scheduling.risk.revision"), value: row.revision },
    { id: "author", label: t("scheduling.risk.createdBy"), value: riskAuthor(row) },
    { id: "created", label: t("scheduling.risk.createdAt"), value: format(row.created_at) },
  ];
}

/** The block's risk in `?peek=<block code>`: category and provenance (a block has no page). */
export function RiskQuickView({ rows, isLoading }: { rows: readonly Risk[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      kind={t("scheduling.risk.block")}
      rows={rows}
      codeOf={(row) => row.code}
      isLoading={isLoading}
      facts={useRiskFacts()}
      status={(row) => <StatusBadge domain="risk" state={row.category} />}
    />
  );
}
