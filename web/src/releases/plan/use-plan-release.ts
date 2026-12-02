/* eslint-disable max-lines-per-function -- build phase (2026-12-01): split in the hardening pass. */
import { useState } from "react";
import type { SyntheticEvent } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useApiClient } from "../../api/ApiClientProvider";
import type { Permit } from "../permits/permits-query";
import { usePermitSubmit } from "../permits/use-permit-submit";
import type { Schemas } from "@wolbachia/api-client";

export type PlannedRelease = Schemas["ReleaseSchedule"];

const REASONS: Record<string, MessageKey> = {
  release_schedule_blocked: "releases.plan.blockedReason",
  release_schedule_conflict: "releases.plan.conflictReason",
  permit_revision_conflict: "releases.plan.staleReason",
};
const reasonKey = (reason: string): MessageKey => REASONS[reason] ?? "releases.plan.failed";

/**
 * Plans one release task on a release point. `expected_revision` is the permit revision on
 * screen; every 409 reason keeps the form and says why. A replay is safe: the backend schedule
 * is idempotent for the same point, day and courier.
 */
export function usePlanRelease(permit: Permit) {
  const client = useApiClient();
  const [planned, setPlanned] = useState<PlannedRelease>();
  const submit = usePermitSubmit(() => undefined, reasonKey);
  const [pointId, setPointId] = useState("");
  const [courierId, setCourierId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [incomplete, setIncomplete] = useState(false);
  const send = (event: SyntheticEvent) => {
    event.preventDefault();
    const missing = pointId === "" || courierId === "" || dueDate === "";
    setIncomplete(missing);
    if (missing) return;
    submit.run(async (guard) => {
      const answer = await client.POST("/api/v1/permits/{id}/schedule/", {
        params: { path: { id: permit.id } },
        body: {
          release_point_id: pointId,
          courier_id: courierId,
          due_date: dueDate,
          expected_revision: permit.revision,
        },
        signal: guard.signal,
      });
      if (answer.data !== undefined) setPlanned(answer.data);
      return answer;
    });
  };
  return {
    pointId,
    courierId,
    dueDate,
    incomplete,
    planned,
    failure: submit.failure,
    isBusy: submit.isBusy,
    setPointId,
    setCourierId,
    setDueDate,
    send,
  };
}
