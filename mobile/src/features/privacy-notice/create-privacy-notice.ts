import { randomUUID } from "expo-crypto";
import type { Attachments } from "../../attachments/create-attachments.ts";
import type { KvStore } from "../../db/kv-store.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import { PrivacyNoticeService } from "./service.ts";

export function createPrivacyNotice(input: {
  readonly kv: KvStore;
  readonly engine: SyncEngine;
  readonly attachments: Attachments;
}): PrivacyNoticeService {
  return new PrivacyNoticeService({
    kv: input.kv,
    engine: input.engine,
    current: input.attachments.session.deps.current,
    uuid: randomUUID,
    now: () => new Date(),
  });
}
