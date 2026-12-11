/**
 * The one status vocabulary of web and mobile: (domain, state) -> tone + label key.
 * The icon follows the tone (success, warning, critical, info, neutral), so a state never
 * shows by color alone and the same tone always has the same icon on every screen.
 *
 * Rules (#448): state values are the ones the API returns (or a documented two-value reading
 * of an API boolean, e.g. `is_active` -> active/inactive); a value with two meanings keeps one
 * entry per domain; `voided` is always neutral with `status.label.voided`; `expired` is always warning;
 * `received` is always success; severity lives only in `incidentSeverity`.
 */
import type { MessageKey } from "./locales/es-MX/index.ts";

export type StatusTone = "success" | "warning" | "critical" | "info" | "neutral";

export interface StatusPresentation {
  readonly tone: StatusTone;
  readonly labelKey: MessageKey;
}

const VOIDED = { tone: "neutral", labelKey: "status.label.voided" } as const;

export const STATUS_REGISTRY = {
  // Operations
  shift: {
    open: { tone: "info", labelKey: "shift.status.open" },
    closed: { tone: "neutral", labelKey: "shift.status.closed" },
    pending: { tone: "warning", labelKey: "shift.status.pending" },
    approved: { tone: "success", labelKey: "shift.status.approved" },
    observed: { tone: "critical", labelKey: "shift.status.observed" },
    outdated: { tone: "warning", labelKey: "shift.status.outdated" },
  },
  shiftCourier: {
    awaiting_courier: { tone: "warning", labelKey: "shift.courierState.awaiting" },
    reply_received: { tone: "info", labelKey: "shift.courierState.replied" },
  },
  /** `EventStatusEnum`: what the server did with a field event. */
  fieldEvent: {
    accepted: { tone: "success", labelKey: "reviews.workspace.accepted" },
    in_review: { tone: "warning", labelKey: "reviews.workspace.inReview" },
    rejected: { tone: "critical", labelKey: "reviews.workspace.rejected" },
  },
  /** `ReviewDecisionStateEnum`. */
  reviewDecision: {
    pending: { tone: "warning", labelKey: "reviews.workspace.pending" },
    accepted: { tone: "success", labelKey: "reviews.workspace.accepted" },
    voided: VOIDED,
  },
  /** `LifecycleEnum` of a source record (transfers and other sourced records). */
  sourceLifecycle: {
    active: { tone: "success", labelKey: "transfers.lifecycle.effective" },
    in_review: { tone: "warning", labelKey: "transfers.lifecycle.inReview" },
    voided: VOIDED,
  },
  relocation: {
    pending: { tone: "warning", labelKey: "relocations.workspace.pending" },
    approved: { tone: "success", labelKey: "relocations.workspace.approved" },
    rejected: { tone: "neutral", labelKey: "relocations.workspace.rejected" },
  },
  incident: {
    open: { tone: "info", labelKey: "incidents.state.open" },
    escalated: { tone: "critical", labelKey: "incidents.workspace.escalated" },
    closed: { tone: "success", labelKey: "incidents.state.closed" },
    voided: VOIDED,
  },
  incidentSeverity: {
    low: { tone: "neutral", labelKey: "incidents.severity.low" },
    medium: { tone: "warning", labelKey: "incidents.severity.medium" },
    high: { tone: "warning", labelKey: "incidents.severity.high" },
    critical: { tone: "critical", labelKey: "incidents.severity.critical" },
  },
  /** Incident type: `is_other` reads as protected, else `is_active`. */
  incidentType: {
    active: { tone: "success", labelKey: "incidentTypes.status.active" },
    inactive: { tone: "neutral", labelKey: "incidentTypes.status.inactive" },
    protected: { tone: "neutral", labelKey: "incidentTypes.status.protected" },
  },
  /** Courier calendar and history on the phone (D4 #373); the phone adds one icon per state. */
  courierRecord: {
    pending: { tone: "neutral", labelKey: "mobile.status.pending" },
    sending: { tone: "info", labelKey: "mobile.status.sending" },
    error: { tone: "critical", labelKey: "mobile.status.error" },
    sent: { tone: "success", labelKey: "mobile.history.received" },
    in_review: { tone: "warning", labelKey: "sync.inbox.inReviewTitle" },
    rejected: { tone: "critical", labelKey: "sync.inbox.rejectedTitle" },
    reviewed: { tone: "success", labelKey: "mobile.calendar.statusAccepted" },
    voided: VOIDED,
    observed: { tone: "warning", labelKey: "mobile.history.observed" },
    scheduled: { tone: "info", labelKey: "mobile.calendar.statusScheduled" },
    done: { tone: "success", labelKey: "mobile.calendar.statusDone" },
    missed: { tone: "warning", labelKey: "mobile.calendar.statusMissed" },
    unconfirmed: { tone: "neutral", labelKey: "mobile.calendar.statusUnconfirmed" },
  },
  // Planning
  /** `CategoryEnum` of a block, plus `none` for an uncategorized one. */
  /** Outcome of one feature of a bulk quadrant import (#462 S2). */
  quadrantImportFeature: {
    valid: { tone: "success", labelKey: "mapEditor.import.valid" },
    invalid: { tone: "critical", labelKey: "mapEditor.import.invalid" },
  },
  risk: {
    high: { tone: "critical", labelKey: "scheduling.risk.high" },
    medium: { tone: "warning", labelKey: "scheduling.risk.medium" },
    low: { tone: "success", labelKey: "scheduling.risk.low" },
    none: { tone: "neutral", labelKey: "scheduling.risk.none" },
  },
  scheduleStep: {
    done: { tone: "success", labelKey: "scheduling.home.state.done" },
    pending: { tone: "info", labelKey: "scheduling.home.state.pending" },
    attention: { tone: "warning", labelKey: "scheduling.home.state.attention" },
    optional: { tone: "neutral", labelKey: "scheduling.home.state.optional" },
  },
  samplingPoint: {
    active: { tone: "success", labelKey: "geography.status.active" },
    retired: { tone: "neutral", labelKey: "geography.status.retired" },
  },
  // Inventory
  /** `InventoryLotStatusEnum`. */
  lot: {
    draft: { tone: "warning", labelKey: "inventory.status.draft" },
    available: { tone: "success", labelKey: "inventory.status.available" },
    blocked: { tone: "critical", labelKey: "inventory.status.blocked" },
  },
  /** `LabelStateEnum`: where a record is in its label lifecycle (derived by the server). */
  labelState: {
    unlabeled: { tone: "warning", labelKey: "labelFlow.state.unlabeled" },
    printed: { tone: "info", labelKey: "labelFlow.state.printed" },
    reprinted: { tone: "info", labelKey: "labelFlow.state.reprinted" },
    applied: { tone: "success", labelKey: "labelFlow.state.applied" },
  },
  /** `PutawayResultStatusEnum`: what scan put-away did with one unit. */
  putawayResult: {
    moved: { tone: "success", labelKey: "stockScan.status.moved" },
    already_there: { tone: "neutral", labelKey: "stockScan.status.alreadyThere" },
    rejected: { tone: "critical", labelKey: "stockScan.status.rejected" },
  },
  location: {
    active: { tone: "success", labelKey: "inventory.status.active" },
    inactive: { tone: "neutral", labelKey: "inventory.status.inactive" },
  },
  /** `EvaluationEnum` of a lot condition reading. */
  lotCondition: {
    normal: { tone: "success", labelKey: "conditions.evaluation.normal" },
    breach: { tone: "warning", labelKey: "conditions.evaluation.breach" },
    unassessed: { tone: "neutral", labelKey: "conditions.evaluation.unassessed" },
  },
  /** `TransferStateEnum`. */
  transfer: {
    prepared: { tone: "neutral", labelKey: "transfers.state.prepared" },
    dispatched: { tone: "info", labelKey: "transfers.state.dispatched" },
    received: { tone: "success", labelKey: "transfers.state.received" },
    discrepancy: { tone: "warning", labelKey: "transfers.state.discrepancy" },
    resolved: { tone: "success", labelKey: "transfers.state.resolved" },
  },
  /** `DiscrepancyStatusEnum` and `SupplyDiscrepancyStatusEnum`. */
  discrepancy: {
    open: { tone: "warning", labelKey: "discrepancies.status.open" },
    closed: { tone: "success", labelKey: "discrepancies.status.closed" },
  },
  /** A transfer hold read from `resolution_id`: `active` without one, `released` with one. */
  transferHold: {
    active: { tone: "warning", labelKey: "discrepancies.holds.active" },
    released: { tone: "success", labelKey: "discrepancies.holds.released" },
  },
  /** A line of the transfer being prepared (W12): can it go, from the stock read's blockers. */
  transferDraftLine: {
    ready: { tone: "success", labelKey: "transfers.new.lineReady" },
    blocked: { tone: "critical", labelKey: "transfers.new.lineBlocked" },
  },
  /** `AssignmentLifecycleStatusEnum`. */
  delivery: {
    planned: { tone: "neutral", labelKey: "allocation.delivery.status.planned" },
    released: { tone: "info", labelKey: "allocation.delivery.status.released" },
    received: { tone: "success", labelKey: "allocation.delivery.status.received" },
    cancelled: VOIDED,
  },
  deliverySignature: {
    verified: { tone: "success", labelKey: "allocation.signature.verified" },
    pending: { tone: "warning", labelKey: "allocation.signature.pending" },
    sent: { tone: "warning", labelKey: "allocation.signature.sent" },
    unassigned: { tone: "neutral", labelKey: "allocation.signature.unassigned" },
    unknown: { tone: "neutral", labelKey: "allocation.signature.unknown" },
  },
  reconciliationLine: {
    pending: { tone: "neutral", labelKey: "allocation.reconciliation.pending" },
    balanced: { tone: "success", labelKey: "allocation.reconciliation.balanced" },
  },
  writeOffRpbi: {
    verified: { tone: "success", labelKey: "allocation.writeOff.rpbiVerified" },
    not_required: { tone: "neutral", labelKey: "allocation.writeOff.rpbiNotRequired" },
  },
  // Laboratory
  bagReception: {
    expected: { tone: "warning", labelKey: "labReception.status.expected" },
    received: { tone: "success", labelKey: "labReception.status.received" },
    noPaddle: { tone: "warning", labelKey: "labReception.table.noPaddle" },
    missing: { tone: "warning", labelKey: "labReception.status.missing" },
    no_reading: { tone: "warning", labelKey: "labReception.status.noEffectiveReading" },
    no_effective_reading: { tone: "warning", labelKey: "labReception.status.noEffectiveReading" },
    pending_count: { tone: "info", labelKey: "labReception.status.pendingCount" },
    counted: { tone: "success", labelKey: "labReception.status.counted" },
    awaiting_independent_qa: {
      tone: "warning",
      labelKey: "labReception.status.awaitingIndependentQa",
    },
    rejected: { tone: "critical", labelKey: "labReception.status.rejected" },
    voided: VOIDED,
    configuration_pending: {
      tone: "warning",
      labelKey: "labReception.status.configurationPending",
    },
  },
  /** `is_lagged` of a reading. */
  readingTiming: {
    on_time: { tone: "success", labelKey: "lab.bag.onTime" },
    lagged: { tone: "warning", labelKey: "lab.bag.lagged" },
  },
  /** Courier's Yes/No on the egg paddle (never a count). */
  eggPaddle: {
    yes: { tone: "success", labelKey: "lab.yes" },
    no: { tone: "neutral", labelKey: "lab.no" },
  },
  eggCount: {
    recorded: { tone: "success", labelKey: "lab.history.recorded" },
    voided: VOIDED,
  },
  /** `LabIndependentQAStateEnum`. */
  recount: {
    awaiting_second: { tone: "warning", labelKey: "lab.recounts.state.awaiting_second" },
    awaiting_third: { tone: "warning", labelKey: "lab.recounts.state.awaiting_third" },
    awaiting_selection: { tone: "warning", labelKey: "lab.recounts.state.awaiting_selection" },
    resolved: { tone: "success", labelKey: "lab.recounts.state.resolved" },
    superseded: { tone: "neutral", labelKey: "lab.recounts.state.superseded" },
    awaiting_configuration: {
      tone: "critical",
      labelKey: "lab.recounts.state.awaiting_configuration",
    },
    awaiting_material: { tone: "critical", labelKey: "lab.recounts.state.awaiting_material" },
  },
  /** `ResultStatusEnum` of a sample. */
  sampleResult: {
    missing: { tone: "neutral", labelKey: "lab.results.status.missing" },
    invalid: { tone: "warning", labelKey: "lab.results.status.invalid" },
    disputed: { tone: "critical", labelKey: "lab.results.status.disputed" },
    positive: { tone: "success", labelKey: "lab.results.status.positive" },
    negative: { tone: "info", labelKey: "lab.results.status.negative" },
  },
  /** UIEB shipment version. */
  shipment: {
    current: { tone: "success", labelKey: "lab.shipments.current" },
    superseded: { tone: "neutral", labelKey: "lab.shipments.superseded" },
  },
  materialRequest: {
    not_delivered: { tone: "info", labelKey: "lab.materials.notDelivered" },
    delivered: { tone: "success", labelKey: "lab.materials.delivered" },
    blocked: { tone: "critical", labelKey: "lab.materials.blocked" },
    voided: VOIDED,
  },
  materialNotice: {
    recorded: { tone: "success", labelKey: "lab.materials.noticeDone" },
    pending: { tone: "warning", labelKey: "lab.materials.noticePending" },
  },
  /** `PcrBatchStatusEnum`. */
  pcrBatch: {
    preparing: { tone: "neutral", labelKey: "pcr.status.preparing" },
    ready_to_ship: { tone: "info", labelKey: "pcr.status.ready_to_ship" },
    shipped: { tone: "warning", labelKey: "pcr.status.shipped" },
    received_by_lab: { tone: "warning", labelKey: "pcr.status.received_by_lab" },
    results_received: { tone: "info", labelKey: "pcr.status.results_received" },
    closed: { tone: "success", labelKey: "pcr.status.closed" },
    voided: VOIDED,
  },
  /** `PcrOutcomeEnum` for Wolbachia: present is the goal. */
  wolbachiaOutcome: {
    positive: { tone: "success", labelKey: "pcr.outcome.positive" },
    negative: { tone: "neutral", labelKey: "pcr.outcome.negative" },
    invalid: { tone: "warning", labelKey: "pcr.outcome.invalid" },
  },
  /** `PcrOutcomeEnum` for dengue: present is an alert. */
  dengueOutcome: {
    positive: { tone: "critical", labelKey: "pcr.outcome.positive" },
    negative: { tone: "success", labelKey: "pcr.outcome.negative" },
    invalid: { tone: "warning", labelKey: "pcr.outcome.invalid" },
  },
  externalLab: {
    active: { tone: "success", labelKey: "pcr.labs.active" },
    inactive: { tone: "neutral", labelKey: "pcr.labs.inactive" },
  },
  /** `EggAnnotationExportStatusEnum`. */
  annotationExport: {
    queued: { tone: "neutral", labelKey: "annotationExport.status.queued" },
    running: { tone: "info", labelKey: "annotationExport.status.running" },
    ready: { tone: "success", labelKey: "annotationExport.status.ready" },
    failed: { tone: "critical", labelKey: "annotationExport.status.failed" },
    expired: { tone: "warning", labelKey: "annotationExport.status.expired" },
  },
  /** `PublicSubmissionStatusEnum` (#458, W75). */
  publicCounting: {
    pending_review: { tone: "warning", labelKey: "publicCounting.status.pendingReview" },
    accepted: { tone: "success", labelKey: "publicCounting.status.accepted" },
    rejected: { tone: "critical", labelKey: "publicCounting.status.rejected" },
  },
  /** W53: whether a count is the current one of its bag. */
  countCurrency: {
    current: { tone: "success", labelKey: "analytics.w53.currentCount" },
    not_current: { tone: "neutral", labelKey: "analytics.w53.notCurrentCount" },
  },
  /** W53 drill: `is_index_excluded` of a reading. */
  readingIndex: {
    included: { tone: "neutral", labelKey: "analytics.w53.includes" },
    excluded: { tone: "warning", labelKey: "analytics.w53.excludedReading" },
  },
  // Releases
  /** Read from the server's `blocked_by`; the browser never recomputes validity. */
  permit: {
    valid: { tone: "success", labelKey: "permits.status.valid" },
    suspended: { tone: "critical", labelKey: "permits.status.suspended" },
    expired: { tone: "warning", labelKey: "permits.status.expired" },
    unavailable: { tone: "neutral", labelKey: "permits.status.unavailable" },
  },
  permitNotice: {
    recorded: { tone: "info", labelKey: "permits.notice.statusRecorded" },
    delivery_unavailable: { tone: "warning", labelKey: "permits.notice.statusDeliveryUnavailable" },
  },
  /** A release with no `blocked_by` was accepted; any blocker keeps it in review. */
  release: {
    accepted: { tone: "success", labelKey: "releases.status.accepted" },
    in_review: { tone: "warning", labelKey: "releases.status.inReview" },
  },
  /** `ReleaseDeviceStatusEnum`. */
  releaseDevice: {
    active: { tone: "success", labelKey: "releases.devices.status.active" },
    inactive: { tone: "warning", labelKey: "releases.devices.status.inactive" },
    retired: { tone: "neutral", labelKey: "releases.devices.status.retired" },
  },
  communityActivity: {
    active: { tone: "success", labelKey: "community.status.active" },
    voided: VOIDED,
  },
  /** `Survey.is_voided` read as two states (W42 larval surveys). */
  larvalSurvey: {
    active: { tone: "success", labelKey: "larval.status.active" },
    voided: VOIDED,
  },
  /** `MetricSnapshot.partial` read as two states (W80 frozen figures). */
  metricSnapshot: {
    complete: { tone: "success", labelKey: "snapshots.status.complete" },
    partial: { tone: "warning", labelKey: "snapshots.status.partial" },
  },
  // Fleet and devices
  motorcycle: {
    available: { tone: "success", labelKey: "fleet.status.available" },
    blocked: { tone: "critical", labelKey: "fleet.status.blockedShort" },
    voided: VOIDED,
  },
  /** `EfficiencyStatusEnum` of a comparable fuel load. */
  fuelEfficiency: {
    ok: { tone: "neutral", labelKey: "fleet.efficiency.ok" },
    review: { tone: "warning", labelKey: "fleet.efficiency.review" },
  },
  phone: {
    active: { tone: "success", labelKey: "phones.status.active" },
    revoked: { tone: "critical", labelKey: "phones.status.revoked" },
  },
  // People
  user: {
    active: { tone: "success", labelKey: "users.status.active" },
    inactive: { tone: "neutral", labelKey: "users.status.inactive" },
  },
  trainingVersion: {
    active: { tone: "success", labelKey: "trainings.state.active" },
    inactive: { tone: "neutral", labelKey: "trainings.state.inactive" },
  },
  trainingEligibility: {
    eligible: { tone: "success", labelKey: "trainings.eligibility.eligible" },
    blocked: { tone: "critical", labelKey: "trainings.eligibility.blocked" },
  },
  /** `EvaluationOutcomeEnum`. */
  evaluation: {
    pass: { tone: "success", labelKey: "evaluations.result.pass" },
    low: { tone: "warning", labelKey: "evaluations.result.low" },
    incomplete: { tone: "warning", labelKey: "evaluations.result.incomplete" },
    critical_failure: { tone: "critical", labelKey: "evaluations.result.criticalFailure" },
  },
  // Settings and administration
  organization: {
    active: { tone: "success", labelKey: "platform.status.active" },
    suspended: { tone: "warning", labelKey: "platform.status.suspended" },
  },
  center: {
    active: { tone: "success", labelKey: "centersAdmin.status.active" },
    inactive: { tone: "neutral", labelKey: "centersAdmin.status.inactive" },
  },
  /** One requirement before a center can be closed. */
  centerCloseCheck: {
    info: { tone: "info", labelKey: "centersAdmin.close.info" },
    ready: { tone: "success", labelKey: "centersAdmin.close.ready" },
    pending: { tone: "warning", labelKey: "centersAdmin.close.pending" },
  },
  /** `CenterMoveResultStatusEnum`. */
  centerMove: {
    moved: { tone: "success", labelKey: "centersAdmin.result.moved" },
    prepared: { tone: "success", labelKey: "centersAdmin.result.prepared" },
    already_prepared: { tone: "success", labelKey: "centersAdmin.result.alreadyPrepared" },
    skipped: { tone: "warning", labelKey: "centersAdmin.result.skipped" },
    failed: { tone: "critical", labelKey: "centersAdmin.result.failed" },
  },
  /** Catalog item: `is_other` reads as fixed, else `is_active`. */
  catalogItem: {
    active: { tone: "success", labelKey: "catalogs.status.active" },
    inactive: { tone: "neutral", labelKey: "catalogs.status.inactive" },
    fixed: { tone: "neutral", labelKey: "catalogs.status.fixed" },
  },
  /** Rule parameter version `StatusEnum`. */
  ruleVersion: {
    scheduled: { tone: "info", labelKey: "rules.status.scheduled" },
    in_force: { tone: "success", labelKey: "rules.status.inForce" },
    superseded: { tone: "neutral", labelKey: "rules.status.superseded" },
    voided: VOIDED,
  },
  apiKey: {
    active: { tone: "success", labelKey: "apiKeys.status.active" },
    scheduled: { tone: "info", labelKey: "apiKeys.status.scheduled" },
    expired: { tone: "warning", labelKey: "apiKeys.status.expired" },
    revoked: { tone: "critical", labelKey: "apiKeys.status.revoked" },
  },
  // Regulatory
  dataTransfer: {
    active: { tone: "success", labelKey: "regulatory.transfers.status.active" },
    scheduled: { tone: "info", labelKey: "regulatory.transfers.status.scheduled" },
    expired: { tone: "warning", labelKey: "regulatory.transfers.status.expired" },
    revoked: { tone: "critical", labelKey: "regulatory.transfers.status.revoked" },
  },
  /** W57: `ExportJob.status` of an export too large for one response. */
  exportJob: {
    queued: { tone: "neutral", labelKey: "regulatory.exports.jobStatusQueued" },
    running: { tone: "info", labelKey: "regulatory.exports.jobStatusRunning" },
    ready: { tone: "success", labelKey: "regulatory.exports.jobStatusReady" },
    failed: { tone: "critical", labelKey: "regulatory.exports.jobStatusFailed" },
    expired: { tone: "warning", labelKey: "regulatory.exports.jobStatusExpired" },
  },
  /** `ArcoStatusEnum`. */
  arcoRequest: {
    // Intake state, not a completed one: an ARCO request that just arrived still needs work.
    received: { tone: "info", labelKey: "regulatory.arco.status.received" },
    in_progress: { tone: "warning", labelKey: "regulatory.arco.status.in_progress" },
    responded: { tone: "info", labelKey: "regulatory.arco.statusResponded" },
    resolved: { tone: "success", labelKey: "regulatory.arco.status.resolved" },
    rejected: { tone: "neutral", labelKey: "regulatory.arco.status.rejected" },
  },
  /** `AccessLogResultEnum`. */
  accessResult: {
    success: { tone: "success", labelKey: "regulatory.access.result.success" },
    rfc_rejected: { tone: "critical", labelKey: "regulatory.access.result.rfc_rejected" },
  },
  /** `RetentionRowActionEnum`. */
  retentionAction: {
    delete: { tone: "critical", labelKey: "regulatory.retention.action.delete" },
    unlink: { tone: "info", labelKey: "regulatory.retention.action.unlink" },
  },
  /** Any record that can be voided (search hits, history, samples, points, readings). */
  record: {
    voided: VOIDED,
  },
} as const satisfies Record<string, Record<string, StatusPresentation>>;

export type StatusDomain = keyof typeof STATUS_REGISTRY;
export type StatusOf<D extends StatusDomain> = keyof (typeof STATUS_REGISTRY)[D];

/** Presentation of a state; an unknown state (a newer server) has none, so callers fall back. */
export function statusOf(domain: StatusDomain, state: string): StatusPresentation | undefined {
  const table: Readonly<Record<string, StatusPresentation>> = STATUS_REGISTRY[domain];
  // hasOwnProperty, not `in`: `constructor` must not resolve (Hermes-safe, no Object.hasOwn).
  return Object.prototype.hasOwnProperty.call(table, state) ? table[state] : undefined;
}

/** The neutral "Unknown status" presentation of a state the registry does not know. */
export const UNKNOWN_STATUS: StatusPresentation = {
  tone: "neutral",
  labelKey: "status.label.unknown",
};

/** Label key of a state, with the generic "Unknown status" for a newer server value. */
export function statusLabelKey(domain: StatusDomain, state: string): MessageKey {
  return (statusOf(domain, state) ?? UNKNOWN_STATUS).labelKey;
}
