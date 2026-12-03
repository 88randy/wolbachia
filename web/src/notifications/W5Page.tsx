import { useTranslation } from "react-i18next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListPage } from "../components/kit/ListPage";
import { PageShell } from "../components/kit/PageShell";
import { useDisplaySettled } from "../session/use-visible-session-state";
import { CardSkeleton } from "../ui/CardSkeleton";
import { InlineNotice } from "../ui/InlineNotice";
import { NotificationPreferences } from "./NotificationPreferences";
import { NotificationTray } from "./NotificationTray";
import { notificationOwner, useNotificationScope } from "./use-notification-scope";

/** W5: the inbox (unread first, grouped by type) and the per-type preferences, as two views. */
export function W5Page() {
  const { t } = useTranslation();
  const scope = useNotificationScope();
  const isSettled = useDisplaySettled(scope.identity.isSettled);
  if (!scope.isAllowed)
    return <InlineNotice tone="warning">{t("notifications.page.denied")}</InlineNotice>;
  if (!isSettled)
    return (
      <PageShell>
        <CardSkeleton />
      </PageShell>
    );
  return <W5Tabs key={notificationOwner(scope)} scope={scope} />;
}

function W5Tabs({ scope }: { scope: ReturnType<typeof useNotificationScope> }) {
  const { t } = useTranslation();
  return (
    <Tabs defaultValue="inbox">
      <ListPage
        title={t("notifications.page.title")}
        views={
          <TabsList aria-label={t("notifications.page.title")}>
            <TabsTrigger value="inbox">{t("notifications.tabs.inbox")}</TabsTrigger>
            <TabsTrigger value="preferences">{t("notifications.tabs.preferences")}</TabsTrigger>
          </TabsList>
        }
      >
        <TabsContent value="inbox">
          <NotificationTray scope={scope} />
        </TabsContent>
        <TabsContent value="preferences">
          <NotificationPreferences scope={scope} />
        </TabsContent>
      </ListPage>
    </Tabs>
  );
}
