import { useT } from "../../i18n/I18nProvider.tsx";
import type { FeatureScreenProps } from "../../navigation/screen-registry.ts";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { Card } from "../../ui/Card.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { noticeView } from "../notifications/notice-codes.ts";
import { useNotice } from "../notifications/use-notices.ts";

/** Read-only detail for a notice the phone has no dedicated screen for (decision, suspension). */
export function NoticeDetailScreen({ route }: FeatureScreenProps<"noticeDetail">) {
  const t = useT();
  const notice = useNotice(route.noticeId);
  const view = notice === null ? null : noticeView(notice.code, notice.params);
  return (
    <ScreenScaffold header={<AppHeader title={t("mobile.noticeDetail.title")} />}>
      <Card>
        <AppText variant="body">
          {view === null ? t("notifications.inbox.unknown") : t(view.messageKey)}
        </AppText>
        {notice === null ? null : (
          <AppText variant="caption" tone="secondary" isMonospace>
            {notice.createdAt}
          </AppText>
        )}
      </Card>
    </ScreenScaffold>
  );
}
