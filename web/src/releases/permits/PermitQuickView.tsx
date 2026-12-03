import { useCan } from "../../session/use-can";
import { useTranslation } from "react-i18next";
import type { Fact } from "../../components/kit/FactList";
import { RowQuickView } from "../../components/kit/RowQuickView";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatDateTime, useFormatValidityEnd } from "../../format/use-format-date-time";
import { factRows } from "./permit-fact-rows";
import { permitStatus } from "./permit-status";
import type { Permit } from "./permits-query";

function usePermitFacts(): (row: Permit) => Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const formatEnd = useFormatValidityEnd();
  const canReadQuadrant = useCan()("quadrant.read");
  return (permit) => {
    const version = permit.current_version;
    if (!version)
      return [
        { id: "version", label: t("permits.detail.number"), value: t("permits.detail.noVersion") },
      ];
    return factRows({ permit, version, t, format, formatEnd, canReadQuadrant })
      .slice(0, -1)
      .map(([label, value]) => ({ id: label, label, value: value || "—" }));
  };
}

/** The permit in `?peek=<code>`: status and the facts of its current official version. */
export function PermitQuickView(props: { rows: readonly Permit[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      {...props}
      kind={t("discovery.typeOne.permit")}
      codeOf={(row) => row.code}
      facts={usePermitFacts()}
      status={(row) => <StatusBadge domain="permit" state={permitStatus(row.blocked_by)} />}
      record={(code) => ({ to: "/releases/permits/$code", params: { code } })}
    />
  );
}
