import { useCallback, useEffect, useMemo, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import { useLocale } from "../../i18n/I18nProvider.tsx";
import { DEFAULT_TIME_ZONE } from "../../sync/format-time.ts";
import type { UnfinishedDraftsService } from "./service.ts";
import type { UnfinishedDraft } from "./types.ts";

export const draftKey = (draft: UnfinishedDraft): string => `${draft.kind}:${draft.id}`;

/** The drafts, read again from the database each time the sheet opens. */
function useDraftList(isOpen: boolean, service: UnfinishedDraftsService) {
  const [drafts, setDrafts] = useState<readonly UnfinishedDraft[]>([]);
  const [hasLoadError, setHasLoadError] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    setHasLoadError(false);
    void service.list().then(
      (next) => {
        if (isCurrent) setDrafts(next);
      },
      () => {
        if (isCurrent) setHasLoadError(true);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [isOpen, service]);
  return { drafts, setDrafts, hasLoadError };
}

function useStartedFormat() {
  const { auth } = useServices();
  const locale = useLocale();
  const timeZone = auth.getSnapshot().profile?.organization?.timezone ?? DEFAULT_TIME_ZONE;
  const format = useMemo(
    () => new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium", timeStyle: "short" }),
    [locale, timeZone],
  );
  return (draft: UnfinishedDraft): string | null =>
    draft.startedAt === null ? null : format.format(new Date(draft.startedAt));
}

/** A failed discard still reads the list again: the database, not the screen, says what is left. */
async function discardThenList(service: UnfinishedDraftsService, draft: UnfinishedDraft) {
  let failed = false;
  try {
    await service.discard(draft.kind, draft.id);
  } catch {
    failed = true;
  }
  return { next: await service.list(), failed };
}

/** Which draft is waiting for its discard confirmation; closing the sheet clears it. */
function useConfirming(isOpen: boolean) {
  const [confirming, setConfirming] = useState<string | null>(null);
  useEffect(() => {
    if (!isOpen) setConfirming(null);
  }, [isOpen]);
  const ask = useCallback((draft: UnfinishedDraft) => {
    setConfirming(draftKey(draft));
  }, []);
  const reset = useCallback(() => {
    setConfirming(null);
  }, []);
  return { confirming, ask, cancel: reset, reset };
}

interface DiscardInput {
  readonly isOpen: boolean;
  readonly service: UnfinishedDraftsService;
  readonly setDrafts: (drafts: readonly UnfinishedDraft[]) => void;
  readonly onChanged: () => void;
  readonly onEmpty: () => void;
}

/**
 * Ask, confirm, discard through the draft's own repository, then read the list again (the truth is
 * the database) and tell the owner, so the sign-out block can be counted again.
 */
function useDiscardFlow({ isOpen, service, setDrafts, onChanged, onEmpty }: DiscardInput) {
  const confirm = useConfirming(isOpen);
  const [hasError, setHasError] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const { reset } = confirm;
  const discard = useCallback(
    (draft: UnfinishedDraft) => {
      setIsBusy(true);
      discardThenList(service, draft)
        .then(({ next, failed }) => {
          setHasError(failed);
          setDrafts(next);
          reset();
          onChanged();
          if (next.length === 0) onEmpty();
        })
        .catch(() => {
          setHasError(true);
        })
        .finally(() => {
          setIsBusy(false);
        });
    },
    [service, setDrafts, reset, onChanged, onEmpty],
  );
  return { ...confirm, hasError, isBusy, discard };
}

export function useUnfinishedDrafts(input: {
  readonly isOpen: boolean;
  readonly onChanged: () => void;
  readonly onEmpty: () => void;
}) {
  const { unfinishedDrafts: service } = useServices();
  const list = useDraftList(input.isOpen, service);
  const flow = useDiscardFlow({
    isOpen: input.isOpen,
    service,
    setDrafts: list.setDrafts,
    onChanged: input.onChanged,
    onEmpty: input.onEmpty,
  });
  return {
    ...flow,
    drafts: list.drafts,
    hasError: list.hasLoadError || flow.hasError,
    startedText: useStartedFormat(),
  };
}
