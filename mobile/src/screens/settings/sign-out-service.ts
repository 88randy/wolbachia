import type { CredentialStore } from "../../auth/credential-store.ts";
import type { SqlExecutor } from "../../db/sql.ts";
import { countPendingWork } from "./settings-service.ts";

export type SignOutResult =
  | { readonly status: "done" }
  | { readonly status: "shiftOpen" }
  | { readonly status: "pending"; readonly remaining: number };

interface SignOutDeps {
  readonly db: SqlExecutor;
  readonly isShiftOpen: () => Promise<boolean>;
  readonly sync: { readonly requestSync: () => Promise<void> };
  readonly credentials: Pick<CredentialStore, "getSnapshot" | "isSessionActive">;
  readonly logout: () => Promise<unknown>;
  readonly end: (sessionId: string | null) => Promise<void>;
}

/**
 * Sign-out: no open shift, one sync pass, nothing left unsynced, then revoke on the server and end
 * the session through the shared single-flight end. Captured work is never discarded.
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
    await this.#deps.sync.requestSync();
    const remaining = await countPendingWork(this.#deps.db);
    if (remaining > 0) return { status: "pending", remaining };
    try {
      await this.#deps.logout();
    } catch {
      // Offline or failed: local data is already synced, so the server session just lapses later.
    }
    if (this.#isStillActive(sessionId)) await this.#deps.end(sessionId);
    return { status: "done" };
  }

  #isStillActive(sessionId: string | null): boolean {
    return (
      this.#deps.credentials.isSessionActive() &&
      this.#deps.credentials.getSnapshot().sessionId === sessionId
    );
  }
}
