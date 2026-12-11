import { randomUUID } from "expo-crypto";
import type { Attachments } from "../../attachments/create-attachments.ts";
import { KvStore } from "../../db/kv-store.ts";
import type { SqlExecutor } from "../../db/sql.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import { PrivacyNoticeService } from "./service.ts";

export function createPrivacyNotice(input: {
  readonly db: SqlExecutor;
  readonly engine: SyncEngine;
  readonly attachments: Attachments;
}): PrivacyNoticeService {
  return new PrivacyNoticeService({
    kv: new KvStore(input.db),
    engine: input.engine,
    current: input.attachments.session.deps.current,
    uuid: randomUUID,
    now: () => new Date(),
  });
}
