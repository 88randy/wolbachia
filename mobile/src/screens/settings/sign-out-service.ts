import type { CredentialStore } from "../../auth/credential-store.ts";
import type { SqlExecutor } from "../../db/sql.ts";
import { hasPendingWork } from "../../features/unfinished-drafts/types.ts";
import type { PendingWork } from "../../features/unfinished-drafts/types.ts";
import { readPendingWork } from "./settings-service.ts";

export type SignOutResult =
  | { readonly status: "done" }
  | { readonly status: "shiftOpen" }
  | { readonly status: "pending"; readonly pending: PendingWork };

interface SignOutDeps {
  readonly db: SqlExecutor;
  readonly isShiftOpen: () => Promise<boolean>;
  /** `retryNow` is the engine's "Intentar ahora": parked events go back to the queue and a pass runs. */
  readonly sync: { readonly retryNow: () => Promise<void> };
  readonly credentials: Pick<CredentialStore, "getSnapshot" | "isSessionActive">;
  readonly logout: () => Promise<unknown>;
  readonly end: (sessionId: string | null) => Promise<void>;
  /** Records that this end was the courier's own choice, so login says "you signed out", not "security". */
  readonly markVoluntary?: (sessionId: string | null) => Promise<void>;
}

/**
 * Sign-out: no open shift, parked events retried with one sync pass, nothing left unsynced, then
 * revoke on the server and end the session through the shared single-flight end. Captured work is
 * never discarded here; the courier resolves unfinished drafts (continue or discard) first.
 * Rule: the local end happens at most once per session id; a revocation that wins the race has
 * already ended it, so we only observe `isSessionActive()` and skip.
 */
export class SignOutService {
  readonly #deps: SignOutDeps;
  #inFlight: Promise<SignOutResult> | null = null;

  constructor(deps: SignOutDeps) {
    this.#deps = deps;
  }

  isShiftOpen(): Promise<boolean> {
    return this.#deps.isShiftOpen();
  }

  /** What is still unresolved on the phone, by kind (the sheet re-reads it after a discard). */
  pendingWork(): Promise<PendingWork> {
    return readPendingWork(this.#deps.db);
  }

  /** A double tap joins the sign-out already running. */
  signOut(): Promise<SignOutResult> {
    if (this.#inFlight !== null) return this.#inFlight;
    const attempt = this.#run().finally(() => {
      if (this.#inFlight === attempt) this.#inFlight = null;
    });
    this.#inFlight = attempt;
    return attempt;
  }

  async #run(): Promise<SignOutResult> {
    const { sessionId } = this.#deps.credentials.getSnapshot();
    if (await this.#deps.isShiftOpen()) return { status: "shiftOpen" };
    await this.#deps.sync.retryNow();
    const pending = await readPendingWork(this.#deps.db);
    if (hasPendingWork(pending)) return { status: "pending", pending };
    try {
      await this.#deps.logout();
    } catch {
      // Offline or failed: local data is already synced, so the server session just lapses later.
    }
    if (this.#isStillActive(sessionId)) {
      await this.#deps.markVoluntary?.(sessionId);
      await this.#deps.end(sessionId);
    }
    return { status: "done" };
  }

  #isStillActive(sessionId: string | null): boolean {
    return (
      this.#deps.credentials.isSessionActive() &&
      this.#deps.credentials.getSnapshot().sessionId === sessionId
    );
  }
}
