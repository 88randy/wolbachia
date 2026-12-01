import { CancelledError, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { useState } from "react";
import { useApiClient } from "../api/ApiClientProvider";
import { useMe } from "../session/use-me";
import { invalidateOrgScoped } from "../session/org-scoped-query";
import { reportSessionError } from "../session/session-events";
import type { SessionGuard } from "../session/use-session-guard";
import { addDays, planningWeek, todayIn, weekStartOf } from "./week-dates";
import { DEFAULT_TIME_ZONE } from "../format/time-zone";
import { riskPreview } from "./risk-preview";
import { runSchedulingWrite, useSchedulingGuard } from "./use-scheduling-guard";

type Source = Schemas["SourceEnum"];
interface PreviewCommand {
  chosen: File;
  week: string;
  source: Source;
  guard: SessionGuard;
}
interface ApplyCommand {
  target: Schemas["Import"];
  guard: SessionGuard;
}

function useImportWeek() {
  const me = useMe();
  const search: Record<string, string | undefined> = useSearch({ strict: false });
  const convention = me.organization?.epi_week ?? "iso";
  const thisWeek = weekStartOf(todayIn(me.organization?.timezone ?? DEFAULT_TIME_ZONE), convention);
  const [week, setWeek] = useState(() => planningWeek(search["week"], thisWeek, convention));
  return {
    week,
    setWeek,
    thisWeek,
    convention,
    weekChoices: [...new Set([addDays(thisWeek, -7), thisWeek, addDays(thisWeek, 7), week])].sort(),
  };
}

function useImportDraft() {
  const week = useImportWeek();
  const [step, setStep] = useState(1);
  const [source, setSource] = useState<Source>("official_import");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Schemas["Import"] | null>(null);
  const [isApplied, setIsApplied] = useState(false);
  const [needsManualRetry, setNeedsManualRetry] = useState(false);
  return {
    ...week,
    step,
    setStep,
    source,
    setSource,
    file,
    setFile,
    preview,
    setPreview,
    isApplied,
    setIsApplied,
    needsManualRetry,
    setNeedsManualRetry,
  };
}

function useImportState() {
  const draft = useImportDraft();
  const client = useApiClient();
  const cache = useQueryClient();
  const begin = useSchedulingGuard();
  return { draft, client, cache, begin };
}
type ImportState = ReturnType<typeof useImportState>;

function reportFailure(state: ImportState, error: unknown, guard: SessionGuard) {
  if (guard.isStale() || error instanceof CancelledError) state.draft.setNeedsManualRetry(true);
  else reportSessionError(error, state.cache);
}

function fileForm(chosen: File) {
  const form = new FormData();
  form.set("file", chosen);
  return form;
}

async function uploadPreview(state: ImportState, command: PreviewCommand) {
  const { chosen, week, source, guard } = command;
  return runSchedulingWrite(
    () => guard,
    async (signal) => {
      const upload = unwrap(
        await state.client.POST("/api/v1/risk-category-import-uploads/", {
          body: { file: chosen.name },
          signal,
          bodySerializer: () => fileForm(chosen),
        }),
      );
      if (guard.isStale()) throw new CancelledError({ silent: true });
      const result = unwrap(
        await state.client.POST("/api/v1/risk-category-imports/", {
          body: { upload_id: upload.upload_id, week, source },
          signal,
        }),
      );
      return { result, guard };
    },
  );
}

function usePreviewUpload(state: ImportState) {
  const mutation = useMutation({
    mutationFn: (command: PreviewCommand) => uploadPreview(state, command),
    onMutate: () => {
      state.draft.setNeedsManualRetry(false);
    },
    onError: (error, command) => {
      reportFailure(state, error, command.guard);
    },
    onSuccess: ({ result, guard }) => {
      if (guard.isStale()) return;
      state.draft.setPreview(result);
      state.draft.setStep(3);
    },
  });
  return {
    ...mutation,
    mutate: (chosen: File) => {
      mutation.mutate({
        chosen,
        week: state.draft.week,
        source: state.draft.source,
        guard: state.begin(),
      });
    },
  };
}

async function applyImport(state: ImportState, { target, guard }: ApplyCommand) {
  return runSchedulingWrite(
    () => guard,
    async (signal) => ({
      result: unwrap(
        await state.client.POST("/api/v1/risk-category-imports/{id}/apply/", {
          params: { path: { id: target.id } },
          body: { expected_revision: target.revision },
          signal,
        }),
      ),
      guard,
    }),
  );
}

function useRiskApplication(state: ImportState) {
  const mutation = useMutation({
    mutationFn: (command: ApplyCommand) => applyImport(state, command),
    onMutate: () => {
      state.draft.setNeedsManualRetry(false);
    },
    onError: (error, command) => {
      reportFailure(state, error, command.guard);
    },
    onSuccess: async ({ guard }) => {
      if (guard.isStale()) return;
      state.draft.setIsApplied(true);
      await Promise.all(
        ["risk", "schedule"].map((resource) => invalidateOrgScoped(state.cache, resource)),
      );
    },
  });
  return {
    ...mutation,
    mutate: (target: Schemas["Import"]) => {
      mutation.mutate({ target, guard: state.begin() });
    },
  };
}

/** The three steps of the weekly import: choose, upload and preview, apply. */
export function useRiskImport() {
  const state = useImportState();
  const send = usePreviewUpload(state);
  const apply = useRiskApplication(state);
  return {
    ...state.draft,
    ...riskPreview(state.draft.preview),
    send,
    apply,
    targetWeek: state.draft.preview?.week_start ?? state.draft.week,
    reset: () => {
      state.draft.setPreview(null);
      state.draft.setStep(2);
      send.reset();
    },
  };
}

export type RiskImport = ReturnType<typeof useRiskImport>;
