import { useTranslation } from "react-i18next";
import { RowQuickView } from "../../components/kit/RowQuickView";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { releaseStatus } from "./release-status";
import type { Release } from "./releases-query";
import { useReleaseFacts } from "./ReleaseFacts";

/** The release in `?peek=<code>`: where it came from, how much and when. */
export function ReleaseQuickView(props: { rows: readonly Release[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      {...props}
      kind={t("discovery.typeOne.release")}
      codeOf={(row) => row.code}
      facts={useReleaseFacts()}
      status={(row) => <StatusBadge domain="release" state={releaseStatus(row)} />}
      record={(code) => ({ to: "/releases/records/$code", params: { code } })}
    />
  );
}
