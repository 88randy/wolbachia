import { useTranslation } from "react-i18next";
import { FormSheet } from "../components/kit/FormSheet";
import { NotificationTrigger } from "./NotificationTrigger";
import { NotificationPanel } from "./NotificationPanel";
import type { useNotificationBell } from "./use-notification-bell";
/** The bell: unread count, and the inbox in a side panel (the kit sheet). */
export function NotificationOverlay({ model }: { model: ReturnType<typeof useNotificationBell> }) {
  const { t } = useTranslation();
  const { scope, query, owner, open, onOpenChange, close } = model;
  const sheet = {
    title: t("notifications.page.title"),
    description: t("notifications.page.purpose"),
    open,
    onOpenChange,
  };
  const refetch = () => {
    void query.refetch();
  };
  return (
    <FormSheet {...sheet} trigger={<NotificationTrigger count={query.data?.unread_total} />}>
      <NotificationPanel
        key={owner}
        {...{ scope, refetch, close }}
        answer={query.data}
        error={query.error}
      />
    </FormSheet>
  );
}
