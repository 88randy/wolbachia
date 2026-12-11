import { useEffect, useState } from "react";
import { ApiError } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useVoidLimits } from "../void";
import { useRetryWindow } from "../quadrants/geography/use-retry-window";
import type { TableState } from "../data-table/table-types";
import type { FleetRecordScope } from "./use-fleet-scope";
import { useFleetDraft } from "./fleet-drafts";
import { permitted, ready } from "./fleet-draft-context";
import type { Context, RecordState } from "./fleet-draft-context";
import { openDraft, changeValue, validateField, selectFiles } from "./fleet-draft-edit";
import { submit } from "./fleet-draft-write";
import { uploadFiles } from "./fleet-draft-upload";
import { review } from "./fleet-draft-review";

function useDraftRetirement(
  scope: FleetRecordScope,
  store: ReturnType<typeof useFleetDraft>,
  record: RecordState,
) {
  useEffect(() => {
    const draft = store.read();
    const denied =
      record.data === null ||
      (record.error instanceof ApiError && [403, 404].includes(record.error.status));
    if (draft && scope.identity.isSettled && (denied || !permitted(scope, draft)))
      store.write(undefined);
  }, [scope, store, record]);
}
function useOperationNotice(scope: FleetRecordScope) {
  const [notice, setNotice] = useState<{ context: string; kind: "saved" | "denied" }>();
  return {
    saved: notice?.context === scope.context && notice.kind === "saved",
    denied: notice?.context === scope.context && notice.kind === "denied",
    setSaved: (saved: boolean) => {
      setNotice(saved ? { context: scope.context, kind: "saved" } : undefined);
    },
    setDenied: () => {
      setNotice({ context: scope.context, kind: "denied" });
    },
  };
}
export function useFleetOperations(scope: FleetRecordScope, record: RecordState) {
  const store = useFleetDraft();
  const cache = useQueryClient();
  const limits = useVoidLimits();
  const notice = useOperationNotice(scope);
  const cooling = useRetryWindow(store.draft?.retryAt ?? 0);
  useDraftRetirement(scope, store, record);
  const context = {
    scope,
    store,
    cache,
    limits,
    record,
    setSaved: notice.setSaved,
    setDenied: notice.setDenied,
  };
  return {
    draft: store.draft,
    saved: notice.saved,
    denied: notice.denied,
    limits,
    cooling,
    ...draftState(context),
    ...draftControls(context),
  };
}
function draftState(context: Context) {
  const { store, scope, record } = context;
  const draft = store.draft;
  return {
    requiresReview: draft?.kind === "clear" && draft.revision !== record.data?.revision,
    visible:
      !!draft &&
      permitted(scope, draft) &&
      record.data?.id === draft.motorcycle &&
      record.data.center === draft.center,
    isUnverified: !ready(context),
    inspectedRevision: inspectedRevision(context),
  };
}
function inspectedRevision(context: Context) {
  const readback = context.store.draft?.readback;
  return readback?.context === context.scope.context ? readback.revision : undefined;
}
function draftControls(context: Context) {
  const close = () => {
    if (context.store.read()?.phase === "idle") context.store.write(undefined);
  };
  return {
    openService: () => {
      openDraft(context);
    },
    openClear: (fault: Schemas["Incident"], state: TableState) => {
      openDraft(context, { fault, state });
    },
    close,
    discard: close,
    change: (field: string, value: string) => {
      changeValue(context, field, value);
    },
    blur: (field: string) => {
      validateField(context, field);
    },
    select: (files: File[]) => {
      selectFiles(context, files);
    },
    upload: () => uploadFiles(context),
    submit: () => submit(context),
    review: () => review(context),
  };
}
