import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { Section } from "../../components/kit/Section";
import { useCan } from "../../session/use-can";
import { useSessionIdentity } from "../../session/use-session-identity";
import { InlineNotice } from "../../ui/InlineNotice";
import { NOTICE_MANAGE, noticeVersionsOptions } from "./notice-admin-requests";
import { NoticePublishSheet } from "./NoticePublishSheet";
import { NoticeVersionsTable } from "./NoticeVersionsTable";

function Versions() {
  const { t } = useTranslation();
  const query = useQuery(noticeVersionsOptions(useApiClient(), useSessionIdentity()));
  if (query.isError)
    return <InlineNotice tone="critical">{t("privacyNotice.admin.loadFailed")}</InlineNotice>;
  if (query.data === undefined)
    return (
      <p aria-busy="true" className="m-0">
        …
      </p>
    );
  if (query.data.length === 0)
    return <p className="m-0 text-label">{t("privacyNotice.admin.historyEmpty")}</p>;
  return <NoticeVersionsTable versions={query.data} />;
}

/** W68 "Privacy notice" section: hidden without `privacy_notice.manage`. */
export function NoticeVersionsSection() {
  const { t } = useTranslation();
  if (!useCan()(NOTICE_MANAGE)) return null;
  return (
    <Section
      title={t("privacyNotice.admin.title")}
      description={t("privacyNotice.admin.description")}
      actions={<NoticePublishSheet />}
    >
      <Versions />
    </Section>
  );
}
