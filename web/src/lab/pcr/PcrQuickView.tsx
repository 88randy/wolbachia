import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { QuickView, QuickViewPanel } from "../../components/kit/QuickView";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatDate } from "../../format/use-formatters";
import { buttonVariants } from "../../ui/button-variants";
import { EmptyValue } from "../../ui/EmptyValue";
import { LabPeek } from "../LabPeek";
import type { PcrRow } from "./pcr-api";
import { targetKey } from "./pcr-status";

function PcrFacts({ row }: { row: PcrRow }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  return (
    <FactList
      facts={[
        { id: "lab", label: t("pcr.col.lab"), value: row.external_lab_name },
        {
          id: "targets",
          label: t("pcr.col.targets"),
          value: row.targets.map((target) => t(targetKey(target))).join(" · "),
        },
        { id: "samples", label: t("pcr.col.samples"), value: row.sample_count },
        { id: "created", label: t("pcr.detail.createdAt"), value: formatDate(row.created_at) },
        {
          id: "shipped",
          label: t("pcr.col.shippedAt"),
          value: row.shipped_at ? formatDate(row.shipped_at) : <EmptyValue />,
        },
      ]}
    />
  );
}

function OpenRecord({ code }: { code: string }) {
  const { t } = useTranslation();
  return (
    <Link to="/lab/pcr/$code" params={{ code }} className={buttonVariants({ variant: "primary" })}>
      {t("kit.quickView.openRecord")}
    </Link>
  );
}

function PcrPeek({ row, code, isLoading }: { row?: PcrRow; code: string; isLoading: boolean }) {
  if (!row) return <LabPeek isLoading={isLoading} />;
  return (
    <QuickViewPanel
      status={<StatusBadge domain="pcrBatch" state={row.status} />}
      actions={<OpenRecord code={code} />}
    >
      <PcrFacts row={row} />
    </QuickViewPanel>
  );
}

/** The PCR test of the row in `?peek=`: its facts, and the full record one click away. */
export function PcrQuickView({ rows, isLoading }: { rows: readonly PcrRow[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <QuickView kind={t("discovery.typeOne.pcr")}>
      {(code) => (
        <PcrPeek row={rows.find((row) => row.code === code)} code={code} isLoading={isLoading} />
      )}
    </QuickView>
  );
}
