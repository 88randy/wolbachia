import type { MessageKey } from "@wolbachia/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import { OutboxWriteError } from "../../outbox/outbox-repository.ts";
import { writeErrorKey } from "../../outbox/write-error-key.ts";
import { DraftBuffer } from "./draft-buffer.ts";
import type { DraftPatch } from "./draft-buffer.ts";
import type { ShiftOpenService, ShiftSnapshot } from "./service.ts";
import type { RecoveryDraft } from "./domain.ts";

/** A monotonic request sequence prevents stale reads from publishing after refresh or unmount. */
export class ShiftSnapshotReader {
  readonly #buffer: DraftBuffer;
  #requestSequence = 0;
  constructor(buffer: DraftBuffer) {
    this.#buffer = buffer;
  }
  invalidate(): void {
    this.#requestSequence += 1;
  }
  async refresh(
    service: Pick<ShiftOpenService, "read">,
    publish: (snapshot: ShiftSnapshot) => void,
  ): Promise<void> {
    const request = ++this.#requestSequence;
    const token = this.#buffer.revision;
    try {
      const saved = await service.read();
      if (request === this.#requestSequence && token === this.#buffer.revision)
        publish(this.#buffer.merge(saved));
    } catch (error) {
      if (request === this.#requestSequence && token === this.#buffer.revision) throw error;
    }
  }
}

function useShiftSubscription(
  reader: ShiftSnapshotReader,
  refresh: () => Promise<void>,
  setError: (key: MessageKey | null) => void,
) {
  const { shiftOpen, engine } = useServices();
  useEffect(() => {
    let isActive = true;
    const update = () => {
      if (isActive)
        void refresh().catch(() => {
          setError("mobile.storage.actionFailed");
        });
    };
    update();
    const unsubEngine = engine.subscribe(update);
    const unsubFeature = shiftOpen.subscribe(update);
    return () => {
      isActive = false;
      reader.invalidate();
      unsubEngine();
      unsubFeature();
    };
  }, [engine, reader, refresh, setError, shiftOpen]);
}
function useShiftSnapshot(buffer: DraftBuffer, setError: (key: MessageKey | null) => void) {
  const { shiftOpen } = useServices();
  const [state, setState] = useState<ShiftSnapshot | null>(null);
  const reader = useRef(new ShiftSnapshotReader(buffer)).current;
  const refresh = useCallback(
    () =>
      reader.refresh(shiftOpen, (saved) => {
        // Same content: keep the previous object so nothing re-renders or blinks.
        setState((current) =>
          current !== null && JSON.stringify(current) === JSON.stringify(saved) ? current : saved,
        );
        setError(null);
      }),
    [reader, shiftOpen, setError],
  );
  useShiftSubscription(reader, refresh, setError);
  return { state, setState, refresh };
}
function useShiftActions(buffer: DraftBuffer, refresh: () => Promise<void>) {
  const { shiftOpen } = useServices();
  const [errorKey, setError] = useState<MessageKey | null>(null);
  const [isBusy, setBusy] = useState(false);
  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await buffer.persist(shiftOpen);
        await action();
        await refresh();
        return true;
      } catch (error) {
        setError(
          error instanceof OutboxWriteError ? writeErrorKey(error) : "mobile.storage.actionFailed",
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [buffer, shiftOpen, refresh],
  );
  return { errorKey, isBusy, run, setError };
}
function useBufferEdits(
  buffer: DraftBuffer,
  snapshot: ReturnType<typeof useShiftSnapshot>,
  setError: (key: MessageKey) => void,
) {
  const { shiftOpen } = useServices();
  const persist = () => {
    snapshot.setState((current) => (current === null ? null : buffer.merge(current)));
    void buffer
      .persist(shiftOpen)
      .then(snapshot.refresh)
      .catch(() => {
        setError("mobile.storage.saveFailed");
      });
  };
  const edit = (patch: DraftPatch) => {
    buffer.edit(patch);
    persist();
  };
  const editRecovery = (patch: Partial<Pick<RecoveryDraft, "odometer" | "note">>) => {
    const shiftId = snapshot.state?.recoveryShift?.shift_id;
    if (!shiftId) return;
    buffer.editRecovery({ shiftId, ...patch });
    persist();
  };
  return { edit, editRecovery };
}
/** Persist every edit; buffer failed writes until an explicit retry or the next successful action. */
export function useM04() {
  const { shiftOpen } = useServices();
  const buffer = useRef(new DraftBuffer()).current;
  const [readError, setReadError] = useState<MessageKey | null>(null);
  const snapshot = useShiftSnapshot(buffer, setReadError);
  const actions = useShiftActions(buffer, snapshot.refresh);
  const edits = useBufferEdits(buffer, snapshot, actions.setError);
  return {
    ...snapshot,
    ...edits,
    service: shiftOpen,
    ...actions,
    recover: () =>
      actions.run(async () => {
        const recovered = await shiftOpen.recover();
        const shiftId = recovered.draft?.recovery?.shiftId;
        if (shiftId && recovered.recoveryShift?.shift_id !== shiftId)
          buffer.completeRecovery(shiftId);
      }),
    errorKey: actions.errorKey ?? readError,
  };
}
export type M04Model = ReturnType<typeof useM04>;
