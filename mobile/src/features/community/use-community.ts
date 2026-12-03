import type { MessageKey } from "@wolbachia/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import { communityErrorKey } from "./community-error-key.ts";
import { BLANK_FORM, formFacts } from "./domain.ts";
import type { CommunityDraft, CommunityState } from "./types.ts";

type Phase = "loading" | "ready" | "failed";
type Refresh = "idle" | "refreshing" | "failed";

/** What the phone already has: the downloaded copy, the saved draft and the local incidents. */
function useCommunityRead() {
  const { community, engine } = useServices();
  const [state, setState] = useState<CommunityState | null>(null);
  const [draft, setDraft] = useState<CommunityDraft | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const load = useCallback(async () => {
    const next = await community.read();
    setState(next);
    setDraft((current) => current ?? next.draft);
  }, [community]);
  useEffect(() => {
    load().then(
      () => {
        setPhase("ready");
      },
      () => {
        setPhase("failed");
      },
    );
  }, [load]);
  // A new local incident reaches the list the moment it is saved.
  useEffect(
    () =>
      engine.subscribe(() => {
        community.read().then(setState, () => undefined);
      }),
    [engine, community],
  );
  return { state, draft, setDraft, phase, load };
}

/** Refreshes the downloaded copy once the local read is done; a failure keeps the old copy. */
function useCommunityDownload(read: ReturnType<typeof useCommunityRead>) {
  const { community } = useServices();
  const [refresh, setRefresh] = useState<Refresh>("idle");
  const { load, phase } = read;
  const download = useCallback(async () => {
    setRefresh("refreshing");
    try {
      await community.refresh();
      await load();
      setRefresh("idle");
    } catch {
      setRefresh("failed");
    }
  }, [community, load]);
  useEffect(() => {
    if (phase === "ready") void download();
  }, [phase, download]);
  return { refresh, download };
}

/** The saved event and its sync status, re-read whenever the engine reports a change. */
function useSavedEvent() {
  const { community, engine } = useServices();
  const [savedEvent, setSavedEvent] = useState<OutboxEvent | null>(null);
  const savedId = useRef<string | null>(null);
  const read = useCallback(async () => {
    if (savedId.current !== null) setSavedEvent(await community.event(savedId.current));
  }, [community]);
  useEffect(
    () =>
      engine.subscribe(() => {
        void read();
      }),
    [engine, read],
  );
  const track = async (id: string | null) => {
    savedId.current = id;
    if (id === null) setSavedEvent(null);
    else await read();
  };
  return { savedEvent, track };
}

/** Edits persist as typed; a failed local write says so and keeps what is on screen. */
function useDraftEdit(
  read: ReturnType<typeof useCommunityRead>,
  onError: (key: MessageKey | null) => void,
) {
  const { community } = useServices();
  const { draft, setDraft } = read;
  return (patch: Partial<CommunityDraft>) => {
    if (draft === null) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    onError(null);
    community.saveDraft(next).catch((error: unknown) => {
      onError(communityErrorKey(error));
    });
  };
}

/** Save is one local write; a refused one keeps the form. Starting another resets to a blank draft. */
function useCommunityActions(read: ReturnType<typeof useCommunityRead>) {
  const { community } = useServices();
  const { savedEvent, track } = useSavedEvent();
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [isSaving, setSaving] = useState(false);
  const busy = useRef(false);
  const edit = useDraftEdit(read, setErrorKey);
  const submit = async () => {
    if (busy.current || read.draft === null) return;
    busy.current = true;
    setSaving(true);
    setErrorKey(null);
    try {
      await track(await community.submit(read.draft));
    } catch (error) {
      setErrorKey(communityErrorKey(error));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const startAnother = () => {
    void track(null);
    read.setDraft(null);
    void read.load();
  };
  return { savedEvent, errorKey, isSaving, edit, submit, startAnother };
}

/**
 * P25 form. Everything reads from the phone: the downloaded types and blocks, the draft saved as
 * it is typed, and the local outbox. Saving never waits for the server.
 */
export function useCommunity() {
  const read = useCommunityRead();
  const { refresh, download } = useCommunityDownload(read);
  const actions = useCommunityActions(read);
  const draft = read.draft ?? { ...BLANK_FORM, eventId: "" };
  const facts = formFacts(read.state?.options ?? null, draft);
  return {
    ...actions,
    phase: read.phase,
    refresh,
    download,
    options: read.state?.options ?? null,
    incidents: read.state?.incidents ?? [],
    draft,
    needsOther: facts.needsOther,
    canSave: read.draft !== null && !actions.isSaving && facts.canSave,
  };
}

export type CommunityModel = ReturnType<typeof useCommunity>;
