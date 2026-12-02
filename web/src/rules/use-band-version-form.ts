import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useApiClient } from "../api/ApiClientProvider";
import { tableErrorKey } from "../data-table/table-error";
import { useFocusAlert } from "../forms/use-focus-alert";
import { invalidateOrgScoped } from "../session/org-scoped-query";
import { reportSessionError } from "../session/session-events";
import { useSessionGuard } from "../session/use-session-guard";
import { useSessionIdentity } from "../session/use-session-identity";
import { BAND_RESOURCE } from "./entomology-bands-query";
import type { BandBound, BandVersion } from "./entomology-bands-query";

export interface BandDraft {
  metric: BandVersion["metric"];
  protocol: string;
  effectiveDate: string;
  isWithdrawal: boolean;
  bounds: { code: BandBound["code"]; upper: string }[];
}

const EMPTY_DRAFT: BandDraft = {
  metric: "icp",
  protocol: "",
  effectiveDate: "",
  isWithdrawal: false,
  bounds: [{ code: "low", upper: "" }],
};

function boundsOf(draft: BandDraft): BandBound[] {
  if (draft.isWithdrawal) return [];
  return draft.bounds.map((bound, index) => ({
    code: bound.code,
    lower: index === 0 ? 0 : Number(draft.bounds[index - 1]?.upper),
    upper: index === draft.bounds.length - 1 ? null : Number(bound.upper),
  }));
}

function useBandFormState() {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [isBusy, setBusy] = useState(false);
  const [isConfirming, setConfirming] = useState(false);
  const [isSaved, setSaved] = useState(false);
  const [error, setError] = useState<MessageKey>();
  return {
    draft,
    setDraft,
    isBusy,
    setBusy,
    isConfirming,
    setConfirming,
    isSaved,
    setSaved,
    error,
    setError,
  };
}

function useBandContext() {
  const client = useApiClient();
  const cache = useQueryClient();
  const identity = useSessionIdentity();
  const begin = useSessionGuard();
  const active = useRef(false);
  return { ...useBandFormState(), client, cache, identity, begin, active };
}

type BandContext = ReturnType<typeof useBandContext>;

async function sendBandVersion(context: BandContext, signal: AbortSignal) {
  const { draft, client } = context;
  unwrap(
    await client.POST("/api/v1/entomology-band-versions/", {
      body: {
        metric: draft.metric,
        protocol: draft.protocol.trim(),
        effective_from: draft.effectiveDate,
        bounds: boundsOf(draft),
      },
      signal,
    }),
  );
}

function rejectBandVersion(context: BandContext, caught: unknown) {
  reportSessionError(caught, context.cache);
  context.setError(
    caught instanceof ApiError && caught.status === 400
      ? "rules.bands.invalid"
      : tableErrorKey(caught),
  );
}

async function publishBandVersion(context: BandContext) {
  if (context.active.current || !context.identity.isSettled) return;
  const guard = context.begin();
  if (guard.isStale()) return;
  context.active.current = true;
  context.setBusy(true);
  context.setError(undefined);
  context.setSaved(false);
  try {
    await sendBandVersion(context, guard.signal);
    if (guard.isStale()) return;
    context.setDraft({ ...EMPTY_DRAFT, metric: context.draft.metric });
    context.setSaved(true);
    void invalidateOrgScoped(context.cache, BAND_RESOURCE);
    void invalidateOrgScoped(context.cache, "w53");
  } catch (caught) {
    if (!guard.isStale()) rejectBandVersion(context, caught);
  } finally {
    context.active.current = false;
    context.setBusy(false);
    context.setConfirming(false);
  }
}

/** One synchronous write gate and the shared session guard protect this immutable publication. */
export function useBandVersionForm() {
  const context = useBandContext();
  return {
    ...context,
    alertRef: useFocusAlert(context.error),
    publish: () => publishBandVersion(context),
  };
}

export type BandFormState = ReturnType<typeof useBandVersionForm>;
