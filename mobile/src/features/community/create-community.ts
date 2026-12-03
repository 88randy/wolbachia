import { randomUUID } from "expo-crypto";
import type { AuthController } from "../../auth/auth-controller.ts";
import type { Attachments } from "../../attachments/create-attachments.ts";
import type { CredentialStore } from "../../auth/credential-store.ts";
import type { TokenStore } from "../../auth/token-store.ts";
import { createScopedApiClient } from "../../api/create-scoped-api-client.ts";
import type { SqlExecutor } from "../../db/sql.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import { readIncidentShift } from "../incidents/shift.ts";
import type { ShiftOpenService } from "../shift-open/service.ts";
import { downloadCommunityOptions } from "./community-api.ts";
import { CommunityService } from "./service.ts";

interface Input {
  readonly db: SqlExecutor;
  readonly auth: AuthController;
  readonly attachments: Attachments;
  readonly shiftOpen: ShiftOpenService;
  readonly engine: SyncEngine;
  readonly tokens: TokenStore & Pick<CredentialStore, "getSnapshot">;
}
export function createCommunity(input: Input): CommunityService {
  return new CommunityService({
    ...input,
    current: input.attachments.session.deps.current,
    canCapture: () => input.auth.getSnapshot().phase === "unlocked",
    shift: () => readIncidentShift(input.shiftOpen),
    download: () => downloadCommunityOptions(createScopedApiClient({ tokens: input.tokens })),
    uuid: randomUUID,
    now: () => new Date(),
  });
}
