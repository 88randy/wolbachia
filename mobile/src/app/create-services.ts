import { createShiftClose } from "../features/shift-close/create-shift-close.ts";
import type { ShiftCloseService } from "../features/shift-close/service.ts";
import { createForegroundGps } from "../features/ovitrap-lifecycle/create-foreground-gps.ts";
import { createOvitrapLifecycle } from "../features/ovitrap-lifecycle/create-ovitrap-lifecycle.ts";
import type { LifecycleService } from "../features/ovitrap-lifecycle/service.ts";
import type { SqlExecutor } from "../db/sql.ts";
import { createDay, createDayBundle } from "../features/day/create-day.ts";
import type { DayService } from "../features/day/service.ts";
import type { DayBundleService } from "../features/day/bundle-service.ts";
import { getRandomBytes, randomUUID } from "expo-crypto";

import { createOvitrapCheck } from "../features/ovitrap-check/create-ovitrap-check.ts";
import type { OvitrapService } from "../features/ovitrap-check/service.ts";
import { createShiftOpen } from "../features/shift-open/create-shift-open.ts";
import { createNativeMapPreparation } from "../features/shift-open/native-map-preparation.ts";
import type { MapPreparationSource } from "../features/shift-open/domain.ts";
import type { ShiftOpenService } from "../features/shift-open/service.ts";

import { createAuth } from "../auth/create-auth.ts";
import { CredentialStore } from "../auth/credential-store.ts";
import { nativeSecrets } from "../auth/native-secrets.ts";
import { readEndedSession } from "../auth/session-journal.ts";
import { createDayAssignments } from "../features/ovitrap-check/day-assignment.ts";
import type { AuthController } from "../auth/auth-controller.ts";
import type { SessionRequests } from "../auth/session-requests.ts";
import { APP_VERSION } from "./app-version.ts";
import type { TokenStore } from "../auth/token-store.ts";
import { BUILD_API_BASE_URL, LAN_HTTP_FLAG, allowsPrivateLanHttp } from "../config/build-config.ts";
import { ServerSettings } from "../config/server-settings.ts";
import { diagnosticSink } from "../features/diagnostics/diagnostic-sink.ts";
import { diagnostics } from "../features/diagnostics/diagnostic-log.ts";
import { KvStore } from "../db/kv-store.ts";
import { openDatabase } from "../db/open-database.ts";
import { OutboxRepository } from "../outbox/outbox-repository.ts";
import { getOrCreateDeviceId } from "../sync/device-id.ts";
import { SyncEngine } from "../sync/sync-engine.ts";
import { createScopedSyncTransport } from "../sync/scoped-sync-transport.ts";
import { createAttachments } from "../attachments/create-attachments.ts";
import { attachmentSyncHooks } from "../attachments/sync-hooks.ts";
import type { Attachments } from "../attachments/create-attachments.ts";
import type { EvidencePort } from "../features/ovitrap-check/types.ts";
import { createNativePhotoAcquisition } from "../attachments/native-photo-acquisition.ts";
import { acceptedEvidenceOwner } from "../attachments/accepted-owner.ts";
import { createSupplyReceipt } from "../features/supply-receipt/create-supply-receipt.ts";
import type { SupplyReceiptService } from "../features/supply-receipt/service.ts";
import { createFuel } from "../features/fuel/create-fuel.ts";
import type { FuelService } from "../features/fuel/service.ts";
import { createCommunity } from "../features/community/create-community.ts";
import type { CommunityService } from "../features/community/service.ts";
import { createPrivacyNotice } from "../features/privacy-notice/create-privacy-notice.ts";
import type { PrivacyNoticeService } from "../features/privacy-notice/service.ts";
import { createIncidents } from "../features/incidents/create-incidents.ts";
import { createMotorcycleChange } from "../features/motorcycle-change/create-motorcycle-change.ts";
import type { MotorcycleChangeService } from "../features/motorcycle-change/service.ts";
import type { IncidentService } from "../features/incidents/service.ts";
import type { ScannerService } from "../features/scanner/service.ts";
import { createScanner } from "../features/scanner/create-scanner.ts";
import { createReleases } from "../features/releases/create-releases.ts";
import type { ReleaseService } from "../features/releases/service.ts";
import { createSamples } from "../features/samples/create-samples.ts";
import type { SampleService } from "../features/samples/service.ts";
import { createHistory } from "../features/history/service.ts";
import type { HistoryService } from "../features/history/service.ts";
import { createCalendar } from "../features/calendar/create-calendar.ts";
import type { CalendarService } from "../features/calendar/service.ts";
import { createTraining } from "../features/training/create-training.ts";
import type { TrainingService } from "../features/training/service.ts";
import { SettingsService } from "../screens/settings/settings-service.ts";
import { UnfinishedDraftsService } from "../features/unfinished-drafts/service.ts";
import { SignOutService } from "../screens/settings/sign-out-service.ts";
import { openShiftId } from "../features/shift-open/can-change.ts";
import { createTrack } from "../features/track/create-track.ts";
import type { TrackRecorder } from "../features/track/track-recorder.ts";

/** Everything the screens share, created once at startup. */
export interface AppServices {
  readonly samples: SampleService;
  readonly releases: ReleaseService;
  readonly history: HistoryService;
  readonly calendar: CalendarService;
  readonly training: TrainingService;
  readonly settings: SettingsService;
  readonly signOut: SignOutService;
  readonly unfinishedDrafts: UnfinishedDraftsService;
  readonly scanner: ScannerService;
  readonly attachments: Attachments;
  readonly supplyReceipt: SupplyReceiptService;
  readonly fuel: FuelService;
  readonly incidents: IncidentService;
  readonly community: CommunityService;
  readonly privacyNotice: PrivacyNoticeService;
  readonly motorcycleChange: MotorcycleChangeService;
  readonly day: DayService;
  readonly auth: AuthController;
  readonly ovitrapCheck: OvitrapService;
  readonly ovitrapLifecycle: LifecycleService;
  readonly shiftOpen: ShiftOpenService;
  readonly shiftClose: ShiftCloseService;
  readonly track: TrackRecorder;
  readonly kv: KvStore;
  readonly outbox: OutboxRepository;
  readonly engine: SyncEngine;
  readonly tokens: TokenStore & Pick<CredentialStore, "getSnapshot">;
  readonly server: ServerSettings;
  readonly deviceId: string;
}

function logEngineError(error: unknown): void {
  // Structured, no event content (it can hold personal data).
  console.warn("sync.engine_error", error instanceof Error ? error.name : "unknown");
}

/** Opens the database and wires the services. Throws if the database cannot be opened. */
export async function createServices(): Promise<AppServices> {
  const db = await openDatabase();
  const kv = new KvStore(db);
  void diagnostics.attach(diagnosticSink(kv));
  const outbox = new OutboxRepository(db, () => new Date());
  const { server, credentials } = await loadIdentity(kv, outbox);
  const deviceId = await getOrCreateDeviceId(kv, randomUUID);
  // Bootstrap cannot run until composition finishes; auth cleanup can use the short projection gate during load.
  let acceptedAuth: AuthController | null = null;
  const bundle = createDayBundle({
    db,
    tokens: credentials,
    requests: () => requests,
    getCaptureIdentity: () => captureIdentity(acceptedAuth, credentials, deviceId),
  });
  const runtime = await createRuntimeAuth({ db, kv, server, credentials, deviceId }, bundle);
  const { auth, credentials: tokens, requests, logout } = runtime;
  acceptedAuth = auth;
  const attachments = createAttachments({ db, auth, tokens, deviceId, requests });
  const shared = { kv, outbox, server, deviceId, tokens, requests, auth, attachments };
  const engine = createEngine(shared, bundle);
  const { day, maps } = createDayMap(db, bundle, tokens);
  const evidence = createNativePhotoAcquisition(() => auth.getSnapshot().phase === "unlocked");
  const shifts = createShift({ ...shared, db, engine, evidence, logout, maps }, bundle);
  const captureDeps = { db, engine, requests, tokens, attachments, evidence, auth, ...shifts };
  const captures = createCaptures(captureDeps, bundle, day);
  const forms = createLocalForms({ ...captureDeps, day, bundle, deviceId });
  const scanner = createScanner(db, bundle, { ...captures, ...forms });
  const reads = createReadScreens({ db, auth, tokens, requests, bundle, deviceId, attachments });
  const privacyNotice = createPrivacyNotice({ kv, engine, attachments });
  return {
    ...shared,
    ...captures,
    ...shifts,
    scanner,
    engine,
    day,
    ...forms,
    ...reads,
    privacyNotice,
  };
}
/** One offline map source for the day map and the shift gate: same files, same checks (#461). */
function createDayMap(db: SqlExecutor, bundle: DayBundleService, tokens: TokenStore) {
  const maps = createNativeMapPreparation(db, () => tokens.getOrigin());
  return { maps, day: createDay(db, bundle, maps) };
}
function createSignOut(deps: {
  readonly db: SqlExecutor;
  readonly engine: SyncEngine;
  readonly shiftOpen: ShiftOpenService;
  readonly tokens: CredentialStore;
  readonly requests: SessionRequests;
  readonly logout: () => Promise<unknown>;
  readonly auth: Pick<AppServices["auth"], "markVoluntaryEnd">;
}): SignOutService {
  const { db, engine, shiftOpen, tokens, requests, logout, auth } = deps;
  return new SignOutService({
    db,
    sync: engine,
    credentials: tokens,
    logout,
    markVoluntary: (sessionId) => auth.markVoluntaryEnd(sessionId),
    end: (sessionId) => requests.end(sessionId),
    isShiftOpen: async () => openShiftId(await shiftOpen.read()) !== null,
  });
}
/** The opening starts the courier track; the track's reconcile owns every later start or stop. */
function createShift(
  deps: Pick<AppServices, "engine" | "tokens" | "auth" | "deviceId" | "attachments"> & {
    readonly db: SqlExecutor;
    readonly evidence: EvidencePort;
    readonly maps: MapPreparationSource;
    readonly requests: SessionRequests;
    readonly tokens: CredentialStore;
    readonly logout: () => Promise<unknown>;
  },
  bundle: DayBundleService,
) {
  const track = createTrack({ ...deps, credentials: deps.tokens, uuid: randomUUID });
  const shiftOpen = createShiftOpen({
    ...deps,
    uuid: randomUUID,
    onOpened: track.reconcile,
    refreshOpenShift: () => bundle.refresh(true),
  });
  return { track, shiftOpen, signOut: createSignOut({ ...deps, shiftOpen }) };
}
function createReadScreens(
  deps: Parameters<typeof createTraining>[0] & { readonly attachments: Attachments },
) {
  const history = createHistory({ ...deps, current: deps.attachments.session.deps.current });
  return {
    history,
    calendar: createCalendar({
      history,
      bundle: deps.bundle,
      auth: deps.auth,
      current: deps.attachments.session.deps.current,
    }),
    training: createTraining(deps),
    settings: new SettingsService({ ...deps, appVersion: APP_VERSION }),
  };
}
function captureIdentity(
  auth: AuthController | null,
  credentials: CredentialStore,
  deviceId: string,
) {
  return acceptedEvidenceOwner({
    profile: auth?.getSnapshot().profile ?? null,
    credentials: credentials.getSnapshot(),
    deviceId,
  });
}

function createCaptures(
  deps: Parameters<typeof createOvitrapCheck>[0] & {
    tokens: CredentialStore;
    auth: AuthController;
  },
  bundle: DayBundleService,
  day: DayService,
) {
  const ovitrapCheck = createOvitrapCheck({
    ...deps,
    gps: createForegroundGps(day.location),
    assignments: createDayAssignments({ bundle, auth: deps.auth }),
    recoverCapture: bundle.recoverCaptureContext,
  });
  return {
    ovitrapCheck,
    unfinishedDrafts: new UnfinishedDraftsService({
      db: deps.db,
      discardOvitrap: (eventId) => ovitrapCheck.discardStale(eventId),
    }),
    ovitrapLifecycle: createOvitrapLifecycle({
      ...deps,
      bundle,
      location: day.location,
      selectTask: (id, expected, admission) => day.select(id, expected, admission),
    }),
  };
}

function createLocalForms(
  input: Parameters<typeof createShiftClose>[0] & { readonly requests: SessionRequests },
) {
  const incidents = createIncidents(input);
  return {
    shiftClose: createShiftClose(input),
    supplyReceipt: createSupplyReceipt(input),
    fuel: createFuel(input),
    incidents,
    community: createCommunity(input),
    motorcycleChange: createMotorcycleChange({ ...input, incidents }),
    releases: createReleases(input),
    samples: createSamples(input),
  };
}

function createRuntimeAuth(
  deps: Pick<AppServices, "kv" | "server" | "deviceId"> & {
    db: SqlExecutor;
    credentials: CredentialStore;
  },
  bundle: DayBundleService,
) {
  return createAuth({
    ...deps,
    clearSessionData: bundle.clearForAuth,
    randomBytes: getRandomBytes,
    now: Date.now,
    appVersion: APP_VERSION,
  });
}

async function loadIdentity(kv: KvStore, outbox: OutboxRepository) {
  const credentials = new CredentialStore(nativeSecrets);
  const server = new ServerSettings(kv, BUILD_API_BASE_URL, {
    credentials,
    outbox,
    allowCleartext: allowsPrivateLanHttp(__DEV__, LAN_HTTP_FLAG),
  });
  await server.load();
  await credentials.load((sessionId) => readEndedSession(kv, sessionId), server.baseUrl());
  return { credentials, server };
}

type EngineDependencies = Pick<
  AppServices,
  "kv" | "outbox" | "server" | "deviceId" | "tokens" | "auth" | "attachments"
> & {
  readonly requests: SessionRequests;
};
function createEngine(deps: EngineDependencies, bundle: DayBundleService): SyncEngine {
  const { kv, outbox, server, deviceId, tokens, requests, auth } = deps;
  return new SyncEngine({
    pass: {
      attachments: attachmentSyncHooks(deps.attachments),
      outbox,
      kv,
      deviceId,
      now: () => new Date(),
      transport: createScopedSyncTransport({ tokens, requests }),
      ...bundle.syncHooks(),
    },
    beforeSync: auth.retrySessionDataCleanup,
    hasSession: () => tokens.hasSyncSession(),
    hasPendingFinalUpload: tokens.hasPendingFinalUpload,
    hasServer: () => (tokens.hasSyncSession() ? tokens.getOrigin() : server.baseUrl()) !== null,
    random: Math.random,
    schedule: scheduleSync,
    report: logEngineError,
  });
}
function scheduleSync(callback: () => void, delayMs: number): () => void {
  const handle = setTimeout(callback, delayMs);
  return () => {
    clearTimeout(handle);
  };
}
