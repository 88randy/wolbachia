import { useTranslation } from "react-i18next";
import { RecordPage } from "../../components/kit/RecordPage";
import { Section } from "../../components/kit/Section";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { PermitBlockers } from "../permits/PermitBlockers";
import { releasePoint, releaseStatus } from "./release-status";
import { ReleaseFacts } from "./ReleaseFacts";
import { PointCoordinates, ReleasePointMap } from "./ReleasePointMap";
import type { Release } from "./releases-query";

/** W46 record: the point on the map (and why it waits for review); facts on the rail. */
export function ReleaseDetail({ release }: { release: Release }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const point = releasePoint(release);
  return (
    <RecordPage
      code={release.code}
      kind={t("discovery.typeOne.release")}
      status={<StatusBadge domain="release" state={releaseStatus(release)} />}
      subtitle={t("releases.detail.title", { when: format(release.device_time) })}
      rail={
        <Section title={t("releases.detail.summary")}>
          <ReleaseFacts release={release} />
        </Section>
      }
    >
      {release.blocked_by.length > 0 && (
        <Section title={t("releases.detail.blockers")}>
          <PermitBlockers blockers={release.blocked_by} />
        </Section>
      )}
      <Section
        title={t("releases.detail.point")}
        description={point ? <PointCoordinates point={point} /> : undefined}
      >
        <ReleasePointMap point={point} />
      </Section>
    </RecordPage>
  );
}
