import { unwrap } from "@wolbachia/api-client";
import type { createMobileApiClient } from "../../api/create-api-client.ts";
import { RemoteSessionEnded } from "../../auth/session-requests.ts";
import type { SessionRequests } from "../../auth/session-requests.ts";
import { readLabelPool } from "./label-pool.ts";
import type { LabelKind, LabelPoolStore } from "./label-pool.ts";

type Client = ReturnType<typeof createMobileApiClient>;
export type LabelPools = Record<LabelKind, LabelPoolStore>;

const FETCH_POOL = {
  ovitrap: (client: Client, signal: AbortSignal) =>
    client.GET("/api/v1/field/ovitrap-labels/", { signal }),
  bag: (client: Client, signal: AbortSignal) => client.GET("/api/v1/field/bag-labels/", { signal }),
};

/**
 * The pools are a convenience for scans and typed codes: a failed download keeps that pool's
 * previous copy and never blocks the other pool or the rest.
 */
export async function downloadLabels(
  requests: Pick<SessionRequests, "run">,
  client: Client,
  labels: LabelPools,
): Promise<void> {
  for (const kind of ["ovitrap", "bag"] as const) {
    const fetchPool = () => FETCH_POOL[kind](client, AbortSignal.timeout(30_000));
    const save = (body: unknown) => labels[kind].save(readLabelPool(body, kind));
    await downloadPool(requests, fetchPool, save);
  }
}

async function downloadPool(
  requests: Pick<SessionRequests, "run">,
  fetchPool: () => ReturnType<(typeof FETCH_POOL)[LabelKind]>,
  save: (body: unknown) => Promise<void>,
): Promise<void> {
  try {
    await save(unwrap(await requests.run(fetchPool)));
  } catch (error) {
    if (error instanceof RemoteSessionEnded) throw error;
  }
}
