import { useTranslation } from "react-i18next";
import { FilterBar } from "../data-table/FilterBar";
import { NotificationFeedback } from "./NotificationFeedback";
import { NotificationReadActions } from "./NotificationReadActions";
import { NotificationTable } from "./NotificationTable";
import { useNotificationTray } from "./use-notification-tray";
import type { useNotificationScope } from "./use-notification-scope";
export function NotificationTray({ scope }: { scope: ReturnType<typeof useNotificationScope> }) {
  const { t } = useTranslation();
  const tray = useNotificationTray(scope);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <NotificationFeedback command={tray.command} retry={tray.command.retry} />
      <FilterBar
        controller={tray.controller}
        actions={
          <>
            <p role="status" aria-live="polite" className="m-0 text-label text-ink-2">
              {t("notifications.inbox.total", { count: tray.head.data?.unread_total ?? "…" })}
            </p>
            <NotificationReadActions
              command={tray.command}
              disabled={!tray.head.data?.unread_total}
            />
          </>
        }
      />
      <NotificationTable tray={tray} />
    </div>
  );
}
