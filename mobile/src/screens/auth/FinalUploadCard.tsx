import { useEffect, useSyncExternalStore } from "react";

import { useServices } from "../../app/services-context.ts";
import { finalUploadStatus } from "../../auth/final-upload-status.ts";
import { useT } from "../../i18n/I18nProvider.tsx";
import { formatClock } from "../../sync/format-time.ts";
import { useOrganizationTimeZone } from "../../sync/use-organization-time-zone.ts";
import { InfoNotice } from "../../ui/InfoNotice.tsx";

const STATE_KEY = {
  sending: "mobile.login.finalSending",
  noSignal: "mobile.login.finalNoSignal",
  retrying: "mobile.login.finalRetrying",
} as const;

/**
 * Login wait: the ended session is still sending its last records. Says how many are left, what
 * the phone is doing and when it last tried; it follows the sync snapshot live and disappears
 * with the wait itself (the login button enables on its own).
 */
export function FinalUploadCard() {
  const t = useT();
  const { engine } = useServices();
  const timeZone = useOrganizationTimeZone();
  const sync = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  useEffect(() => {
    // Opening the screen asks for a pass at once (the engine coalesces and keeps its own backoff).
    void engine.requestSync();
  }, [engine]);
  const status = finalUploadStatus(sync);
  const lines = [
    status.left > 0
      ? t("mobile.login.finalLeft", { count: status.left })
      : t("mobile.login.finalNoneLeft"),
    t(STATE_KEY[status.state]),
    status.lastAttemptAt === null
      ? null
      : t("mobile.login.finalLastAttempt", { time: formatClock(status.lastAttemptAt, timeZone) }),
  ];
  return (
    <InfoNotice
      tone={status.state === "sending" ? "info" : "warning"}
      title={t("mobile.login.finalTitle")}
      message={lines.filter((line) => line !== null).join("\n")}
    />
  );
}
