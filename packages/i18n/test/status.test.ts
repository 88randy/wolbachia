import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { messages, STATUS_REGISTRY, statusLabelKey, statusOf } from "../src/index.ts";
import type { StatusDomain, StatusPresentation } from "../src/index.ts";

const entries: [string, string, StatusPresentation][] = Object.entries(STATUS_REGISTRY).flatMap(
  ([domain, states]) =>
    Object.entries(states as Record<string, StatusPresentation>).map(
      ([state, status]): [string, string, StatusPresentation] => [domain, state, status],
    ),
);

/** Domains whose states are an API enum: every value the server can send needs an entry. */
const API_ENUMS: Partial<Record<StatusDomain, readonly string[]>> = {
  shift: ["ShiftStatusEnum"],
  shiftCourier: ["CourierStateEnum"],
  fieldEvent: ["EventStatusEnum", "SourceStatusEnum"],
  reviewDecision: ["ReviewDecisionStateEnum"],
  sourceLifecycle: ["LifecycleEnum"],
  relocation: ["RelocationHistoryEntryStatusEnum"],
  incident: ["IncidentStateEnum"],
  incidentSeverity: ["SeverityEnum"],
  risk: ["CategoryEnum"],
  lot: ["InventoryLotStatusEnum"],
  labelState: ["LabelStateEnum"],
  putawayResult: ["PutawayResultStatusEnum"],
  lotCondition: ["EvaluationEnum"],
  transfer: ["TransferStateEnum"],
  discrepancy: ["DiscrepancyStatusEnum", "SupplyDiscrepancyStatusEnum"],
  delivery: ["AssignmentLifecycleStatusEnum"],
  bagReception: ["LabBagSummaryStatusEnum", "LabDiscrepancyKindEnum"],
  recount: ["LabIndependentQAStateEnum"],
  sampleResult: ["ResultStatusEnum"],
  pcrBatch: ["PcrBatchStatusEnum"],
  wolbachiaOutcome: ["PcrOutcomeEnum"],
  dengueOutcome: ["PcrOutcomeEnum"],
  annotationExport: ["EggAnnotationExportStatusEnum"],
  fuelEfficiency: ["EfficiencyStatusEnum"],
  releaseDevice: ["ReleaseDeviceStatusEnum"],
  evaluation: ["EvaluationOutcomeEnum"],
  centerMove: ["CenterMoveResultStatusEnum"],
  ruleVersion: ["StatusEnum"],
  arcoRequest: ["ArcoStatusEnum"],
  accessResult: ["AccessLogResultEnum"],
  retentionAction: ["RetentionRowActionEnum"],
};

/** `unavailable` is not comparable: the screen shows the gap text instead of a pill. */
const NOT_A_STATE: Partial<Record<StatusDomain, readonly string[]>> = {
  fuelEfficiency: ["unavailable"],
};

/** Enum values of a component schema in the generated OpenAPI document. */
function enumValues(yaml: string, name: string): string[] {
  const start = yaml.indexOf(`\n    ${name}:\n`);
  assert.notEqual(start, -1, `${name} is not in openapi.yaml`);
  const block = yaml.slice(start + 1).split(/\n {4}\S/)[0] ?? "";
  const values = [...block.matchAll(/^ {6}- '?"?([^'"\n]+)'?"?$/gm)].map((match) => match[1] ?? "");
  assert.notEqual(values.length, 0, `${name} has no values`);
  return values;
}

void describe("status registry", () => {
  void test("every registry state has a label in every locale", () => {
    for (const [domain, state, status] of entries) {
      const missing = Object.values(messages).filter((catalog) => !catalog[status.labelKey]);
      assert.equal(missing.length, 0, `${domain}.${state} -> ${status.labelKey}`);
    }
  });

  void test("every API enum value used as a status has a registry entry", () => {
    const yaml = readFileSync(new URL("../../api-client/openapi.yaml", import.meta.url), "utf8");
    const missing = Object.entries(API_ENUMS).flatMap(([domain, names]) =>
      names
        .flatMap((name) => enumValues(yaml, name))
        .filter((value) => !(NOT_A_STATE[domain as StatusDomain] ?? []).includes(value))
        .filter((value) => !statusOf(domain as StatusDomain, value))
        .map((value) => `${domain}.${value}`),
    );
    assert.deepEqual(missing, []);
  });

  void test("voided, expired, received and severity look the same on every screen", () => {
    const expected: Record<string, string> = { voided: "neutral", expired: "warning" };
    for (const [domain, state, status] of entries) {
      if (state in expected) assert.equal(status.tone, expected[state], `${domain}.${state}`);
      if (state === "voided") assert.equal(status.labelKey, "status.label.voided", domain);
      // Goods "received" are done (success); an ARCO request "received" is intake (info).
      if (state === "received")
        assert.equal(
          status.tone,
          domain === "arcoRequest" ? "info" : "success",
          `${domain}.${state}`,
        );
      if (status.labelKey.startsWith("incidents.severity."))
        assert.equal(domain, "incidentSeverity", `${domain}.${state}`);
    }
  });

  void test("an unknown state has no presentation and reads as the generic unknown label", () => {
    assert.equal(statusOf("shift", "not-a-state"), undefined);
    assert.equal(statusOf("shift", "constructor"), undefined);
    assert.equal(statusLabelKey("shift", "not-a-state"), "status.label.unknown");
    assert.deepEqual(statusOf("incident", "escalated"), {
      tone: "critical",
      labelKey: "incidents.workspace.escalated",
    });
  });
});
