import { useEffect, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import { useSyncSnapshot } from "../../sync/use-sync.ts";
import type { Notice } from "./notice-contract.ts";
import { NOTICE_PREFIX, parseStoredNotices } from "./projection-state.ts";

const NOTICE_LIMIT = 50;

/** The downloaded notices, newest first; re-read after every sync pass. */
export function useNotices(): readonly Notice[] {
  const { kv } = useServices();
  const { lastSyncAt } = useSyncSnapshot();
  const [notices, setNotices] = useState<readonly Notice[]>([]);
  useEffect(() => {
    let isCurrent = true;
    void kv
      .valuesWithPrefix(NOTICE_PREFIX)
      .then((values) => {
        if (isCurrent) setNotices(parseStoredNotices(values).slice(0, NOTICE_LIMIT));
      })
      .catch(() => undefined); // Notices are hints: keep what is shown.
    return () => {
      isCurrent = false;
    };
  }, [kv, lastSyncAt]);
  return notices;
}

export function useNotice(id: string): Notice | null {
  return useNotices().find((notice) => notice.id === id) ?? null;
}
