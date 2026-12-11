import { unwrap } from "@wolbachia/api-client";
import type { useLabScope } from "../use-lab-scope";
import type { PcrDetail, PcrResultRow } from "./pcr-api";

export type PcrCommand =
  | { kind: "ready" | "receive" | "close"; occurred_at?: string | null }
  | {
      kind: "ship";
      occurred_at?: string | null;
      tracking_number: string;
      carrier: string;
      evidence_id?: string | null;
    }
  | { kind: "undo" | "void"; reason: string }
  | { kind: "void_result"; result_id: string; reason: string }
  | { kind: "report"; upload_id: string }
  | { kind: "results"; rows: PcrResultRow[] };

interface Target {
  client: ReturnType<typeof useLabScope>["client"];
  batchId: string;
}

type Kind<K extends PcrCommand["kind"]> = Extract<PcrCommand, { kind: K }>;

async function runStep({ client, batchId }: Target, command: Kind<"ready" | "receive" | "close">) {
  const path = { params: { path: { id: batchId } } };
  switch (command.kind) {
    case "ready":
      return unwrap(await client.POST("/api/v1/pcr-batches/{id}/ready/", { ...path, body: {} }));
    case "receive":
      return unwrap(
        await client.POST("/api/v1/pcr-batches/{id}/receive/", {
          ...path,
          body: { occurred_at: command.occurred_at ?? null },
        }),
      );
    case "close":
      return unwrap(await client.POST("/api/v1/pcr-batches/{id}/close/", { ...path, body: {} }));
  }
}

async function runShip({ client, batchId }: Target, command: Kind<"ship">) {
  const body = {
    occurred_at: command.occurred_at ?? null,
    tracking_number: command.tracking_number,
    carrier: command.carrier,
    evidence_id: command.evidence_id ?? null,
  };
  const path = { params: { path: { id: batchId } } };
  return unwrap(await client.POST("/api/v1/pcr-batches/{id}/ship/", { ...path, body }));
}

async function runCorrection(
  { client, batchId }: Target,
  command: Kind<"undo" | "void" | "void_result">,
) {
  const path = { params: { path: { id: batchId } } };
  const body = { reason: command.reason };
  switch (command.kind) {
    case "undo":
      return unwrap(await client.POST("/api/v1/pcr-batches/{id}/undo/", { ...path, body }));
    case "void":
      return unwrap(await client.POST("/api/v1/pcr-batches/{id}/void/", { ...path, body }));
    case "void_result":
      return unwrap(
        await client.POST("/api/v1/pcr-batches/{id}/results/{result_id}/void/", {
          params: { path: { id: batchId, result_id: command.result_id } },
          body,
        }),
      );
  }
}

async function runData({ client, batchId }: Target, command: Kind<"report" | "results">) {
  const path = { params: { path: { id: batchId } } };
  if (command.kind === "report")
    return unwrap(
      await client.POST("/api/v1/pcr-batches/{id}/reports/", {
        ...path,
        body: { upload_id: command.upload_id },
      }),
    );
  return unwrap(
    await client.POST("/api/v1/pcr-batches/{id}/results/", {
      ...path,
      body: { rows: command.rows },
    }),
  );
}

/** Sends one command of the batch and answers the fresh detail. */
export function runPcrCommand(target: Target, command: PcrCommand): Promise<PcrDetail> {
  switch (command.kind) {
    case "ready":
    case "receive":
    case "close":
      return runStep(target, command);
    case "ship":
      return runShip(target, command);
    case "report":
    case "results":
      return runData(target, command);
    default:
      return runCorrection(target, command);
  }
}
