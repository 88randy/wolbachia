import { useSyncExternalStore } from "react";

import { useServices } from "../../app/services-context.ts";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";

/** Records the server refused stay on the phone; the login says so instead of hiding them. */
export function ParkedRecordsNotice() {
  const t = useT();
  const { engine } = useServices();
  const { counts } = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  if (counts.error === 0) return null;
  return <InfoNotice tone="warning" message={t("mobile.login.parked", { count: counts.error })} />;
}
