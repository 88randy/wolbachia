import { useTranslation } from "react-i18next";
import { RecordPage } from "../../components/kit/RecordPage";
import { Section } from "../../components/kit/Section";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { DetailCenter } from "../../components/templates/DetailCenter";
import { PermitActions } from "./PermitActions";
import { PermitBlockedBanner } from "./PermitBlockedBanner";
import { PermitFacts } from "./PermitFacts";
import { permitStatus } from "./permit-status";
import { PermitSuspension } from "./PermitSuspension";
import { PermitZone } from "./PermitZone";
import type { Permit } from "./permits-query";

function PermitRail({ permit }: { permit: Permit }) {
  const { t } = useTranslation();
  const version = permit.current_version;
  return (
    <Section title={t("kit.record.summary")}>
      {version ? (
        <PermitFacts permit={permit} version={version} />
      ) : (
        <p className="m-0 text-label text-ink-2">{t("permits.detail.noVersion")}</p>
      )}
    </Section>
  );
}

/** W45 on the record template: zone and suspension in the main column, version facts on the rail. */
export function PermitRecord({ permit }: { permit: Permit }) {
  const { t } = useTranslation();
  const status = permitStatus(permit.blocked_by);
  return (
    <RecordPage
      code={permit.code}
      kind={t("discovery.typeOne.permit")}
      status={<StatusBadge domain="permit" state={status} />}
      subtitle={<DetailCenter centerId={permit.center} />}
      actions={<PermitActions permit={permit} />}
      notices={<PermitBlockedBanner blockers={permit.blocked_by} />}
      rail={<PermitRail permit={permit} />}
    >
      <PermitZone geometry={permit.current_version?.geometry} status={status} />
      {permit.suspension && <PermitSuspension suspension={permit.suspension} />}
    </RecordPage>
  );
}
