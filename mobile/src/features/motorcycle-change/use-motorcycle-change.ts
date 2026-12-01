import type { MessageKey } from "@wolbachia/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import { OutboxWriteError } from "../../outbox/outbox-repository.ts";
import { writeErrorKey } from "../../outbox/write-error-key.ts";
import { stepIssue, stepsFor } from "./domain.ts";
import type { ChangeDraft, ChangeIssue, ChangeStep } from "./domain.ts";
import { ChangeError } from "./service.ts";
import type { ChangePatch, ChangeState } from "./service.ts";

function errorKeyOf(error: unknown): MessageKey {
  if (error instanceof ChangeError) {
    if (error.code === "invalid" && error.issue !== null) return `motoChange.issue.${error.issue}`;
    if (error.code === "invalid") return "motoChange.incident.incomplete";
    return `motoChange.error.${error.code}`;
  }
  return error instanceof OutboxWriteError ? writeErrorKey(error) : "mobile.storage.actionFailed";
}

/** Latest state with a monotonic request id, so a slow read never overwrites a newer one. */
function useChangeState() {
  const { motorcycleChange: service, engine } = useServices();
  const [state, setState] = useState<ChangeState | null>(null);
  const sequence = useRef(0);
  const invalidate = useCallback(() => {
    sequence.current++;
  }, []);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const next = await service.read();
    if (request === sequence.current) setState(next);
  }, [service]);
  useEffect(() => {
    const update = () => {
      void refresh().catch(() => undefined);
    };
    update();
    const stops = [service.subscribe(update), engine.subscribe(update)];
    return () => {
      invalidate();
      stops.forEach((stop) => {
        stop();
      });
    };
  }, [engine, refresh, invalidate, service]);
  return { state, refresh };
}

/**
 * Typed text shows at once and is written behind it: `overlay` holds what the courier typed until
 * the write lands, so a slow SQLite never eats a keystroke (the shift opening does the same).
 */
function useEdits(
  state: ChangeState | null,
  refresh: () => Promise<void>,
  setError: (key: MessageKey) => void,
) {
  const { motorcycleChange: service } = useServices();
  const [overlay, setOverlay] = useState<ChangePatch>({});
  const revision = useRef(0);
  const edit = (patch: ChangePatch) => {
    const mine = ++revision.current;
    const isOtherReplacement =
      patch.toCode !== undefined && patch.toCode !== (overlay.toCode ?? state?.draft?.toCode);
    const reset = isOtherReplacement && patch.checks === undefined ? { checks: [] } : {};
    setOverlay((current) => ({ ...current, ...patch, ...reset }));
    void service
      .update(patch)
      .then(refresh)
      .catch((error: unknown) => {
        setError(errorKeyOf(error));
      })
      .finally(() => {
        if (revision.current === mine) setOverlay({});
      });
  };
  const draft: ChangeDraft | null = state?.draft ? { ...state.draft, ...overlay } : null;
  return { draft, edit };
}

/** Downloads the lists when the screen opens; offline, the copy already on the phone is used. */
function useCatalogDownload(refresh: () => Promise<void>) {
  const { shiftOpen } = useServices();
  const [isDownloading, setDownloading] = useState(false);
  const download = useCallback(() => {
    setDownloading(true);
    void shiftOpen
      .refreshCatalog()
      .catch(() => undefined)
      .then(refresh)
      .catch(() => undefined)
      .finally(() => {
        setDownloading(false);
      });
  }, [shiftOpen, refresh]);
  useEffect(download, [download]);
  return { isDownloading, download };
}

/** One local action at a time: busy while it runs, its failure becomes a message, never a throw. */
function useRun(refresh: () => Promise<void>, setError: (key: MessageKey | null) => void) {
  const [isBusy, setBusy] = useState(false);
  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await refresh();
        return true;
      } catch (error) {
        setError(errorKeyOf(error));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh, setError],
  );
  return { isBusy, run };
}

/** What stops each step, and the one before/after it for this reason. */
function useSteps(
  state: ChangeState | null,
  draft: ChangeDraft | null,
  edit: (patch: ChangePatch) => void,
) {
  const input =
    state && draft
      ? { draft, catalog: state.catalog, current: state.current, startKm: state.startKm }
      : null;
  const steps = draft ? stepsFor(draft) : [];
  const move = (offset: number) => {
    const next = steps[steps.indexOf(draft?.step ?? "reason") + offset];
    if (next !== undefined) edit({ step: next });
  };
  return {
    steps,
    issueOf: (step: ChangeStep): ChangeIssue | null =>
      input === null ? null : stepIssue(step, input),
    next: () => {
      move(1);
    },
    back: () => {
      move(-1);
    },
  };
}

/** Everything the change screens need; the screens stay presentational. */
export function useMotorcycleChange() {
  const { motorcycleChange: service } = useServices();
  const { state, refresh } = useChangeState();
  const catalog = useCatalogDownload(refresh);
  const [errorKey, setError] = useState<MessageKey | null>(null);
  const [hasSaved, setSaved] = useState(false);
  const { draft, edit } = useEdits(state, refresh, setError);
  const { isBusy, run } = useRun(refresh, setError);
  const steps = useSteps(state, draft, edit);
  return {
    ...steps,
    ...catalog,
    state,
    draft,
    errorKey,
    isBusy,
    hasSaved,
    edit,
    begin: () => run(() => service.start()),
    discard: () => run(() => service.discard()),
    /** Never throws: the failure becomes `errorKey`, so a caller can chain it behind other writes. */
    save: async (incidentDraftId?: string) => {
      if (await run(() => service.save(incidentDraftId))) setSaved(true);
    },
  };
}
export type ChangeModel = ReturnType<typeof useMotorcycleChange>;
