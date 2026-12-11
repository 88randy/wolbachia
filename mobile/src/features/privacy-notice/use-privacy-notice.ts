import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useServices } from "../../app/services-context.ts";
import { useLocale } from "../../i18n/I18nProvider.tsx";
import { useSyncSnapshot } from "../../sync/use-sync.ts";
import type { NoticeGateState, PrivacyNoticeService } from "./service.ts";

const NONE: NoticeGateState = { notice: null, isRequired: false };

/** Saves the acknowledgment once at a time; a failed write is shown and can be retried. */
function useAcknowledge(service: PrivacyNoticeService, state: NoticeGateState) {
  const [isBusy, setIsBusy] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const acknowledge = async (given: ReadonlySet<string>) => {
    if (state.notice === null || isBusy) return;
    setIsBusy(true);
    setHasFailed(false);
    try {
      await service.acknowledge(state.notice, given);
    } catch {
      setHasFailed(true);
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, hasFailed, acknowledge };
}

/**
 * Whether the phone must show the notice now. Re-read after every sync pass (a new bootstrap can
 * bring a new version) and after the person acknowledges. `isUnlocked` keeps it off the lock screen.
 */
export function usePrivacyNotice(isUnlocked: boolean) {
  const { privacyNotice, auth } = useServices();
  const locale = useLocale();
  const { lastSyncAt } = useSyncSnapshot();
  const profile = useSyncExternalStore(auth.subscribe, () => auth.getSnapshot().profile);
  const [state, setState] = useState<NoticeGateState>(NONE);
  const server = profile?.notice ?? null;
  const load = useCallback(
    () => privacyNotice.read(locale, server).then(setState, () => undefined),
    [privacyNotice, locale, server],
  );
  useEffect(() => {
    if (!isUnlocked) return undefined;
    void load();
    return privacyNotice.subscribe(() => void load());
  }, [isUnlocked, load, privacyNotice, lastSyncAt]);
  return {
    ...state,
    isRequired: isUnlocked && state.isRequired,
    ...useAcknowledge(privacyNotice, state),
  };
}
