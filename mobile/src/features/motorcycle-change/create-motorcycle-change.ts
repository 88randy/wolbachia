import { randomUUID } from "expo-crypto";
import type { SqlExecutor } from "../../db/sql.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import type { IncidentService } from "../incidents/service.ts";
import type { ShiftOpenService } from "../shift-open/service.ts";
import { ShiftOpenStore } from "../shift-open/store.ts";
import { MotorcycleChangeService } from "./service.ts";
import { MotorcycleChangeStore } from "./store.ts";

interface Input {
  readonly db: SqlExecutor;
  readonly engine: SyncEngine;
  readonly shiftOpen: ShiftOpenService;
  readonly incidents: IncidentService;
}
export function createMotorcycleChange(input: Input): MotorcycleChangeService {
  return new MotorcycleChangeService({
    store: new MotorcycleChangeStore(input.db),
    shiftStore: new ShiftOpenStore(input.db),
    shiftOpen: input.shiftOpen,
    incidents: input.incidents,
    engine: input.engine,
    now: () => new Date(),
    uuid: randomUUID,
  });
}
