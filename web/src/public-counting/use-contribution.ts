import { useReducer, useRef, useState } from "react";
import type { Schemas } from "@wolbachia/api-client";
import { useApiClient } from "../api/ApiClientProvider";
import type { AnnotationTool } from "../lab/annotation-canvas-types";
import { annotationReducer, createAnnotationState } from "../lab/annotation-state";
import {
  contributionFailure,
  submitContribution,
  uploadContributionPhoto,
  type ContributionFailure,
} from "./contribute-api";

export interface ContributionPhoto {
  file: File;
  uploadId: string;
  width: number;
  height: number;
}

type Phase = "choose" | "uploading" | "edit" | "sending" | "done";
const TOOL_VERSION = "aedesvision-web-public-1";

interface ContributionLink {
  slug: string;
  token: string;
  licenceVersion: string;
  /** Reloads the page answer so the new licence text is shown before accepting again. */
  onLicenceOutdated: () => void;
}

function useContributionState() {
  const [marks, dispatch] = useReducer(annotationReducer, [], createAnnotationState);
  const [phase, setPhase] = useState<Phase>("choose");
  const [photo, setPhoto] = useState<ContributionPhoto>();
  const [tool, setTool] = useState<AnnotationTool>("point");
  const [accepted, setAccepted] = useState(false);
  const [failure, setFailure] = useState<ContributionFailure>();
  const [result, setResult] = useState<Schemas["PublicSubmission"]>();
  const submissionId = useRef("");
  const started = useRef(0);
  return {
    ...{ marks, dispatch, phase, setPhase, photo, setPhoto, tool, setTool },
    ...{ accepted, setAccepted, failure, setFailure, result, setResult, submissionId, started },
  };
}
type State = ReturnType<typeof useContributionState>;

function submissionBody(state: State, photo: ContributionPhoto, licenceVersion: string) {
  return {
    client_submission_id: state.submissionId.current,
    upload_id: photo.uploadId,
    image_width: photo.width,
    image_height: photo.height,
    marks: state.marks.marks,
    tool_version: TOOL_VERSION,
    elapsed_seconds: Math.round((Date.now() - state.started.current) / 1000),
    licence_version: licenceVersion,
    licence_accepted: true,
  };
}

function useChoose(state: State, link: ContributionLink) {
  const client = useApiClient();
  return async (file: File) => {
    state.setFailure(undefined);
    state.setPhase("uploading");
    try {
      const answer = await uploadContributionPhoto(client, { ...link, file });
      const { upload_id: uploadId, image_width: width, image_height: height } = answer;
      state.setPhoto({ file, uploadId, width, height });
      state.dispatch({ type: "reset", marks: [] });
      // One id per photo: a retry after a lost answer returns the stored submission (issue 458).
      state.submissionId.current = crypto.randomUUID();
      state.started.current = Date.now();
      state.setPhase("edit");
    } catch (error) {
      state.setFailure(contributionFailure(error));
      state.setPhase("choose");
    }
  };
}

function useSend(state: State, link: ContributionLink) {
  const client = useApiClient();
  return async () => {
    if (!state.photo) return;
    if (!state.accepted) {
      state.setFailure({ key: "publicCounting.public.acceptRequired", params: {} });
      return;
    }
    state.setFailure(undefined);
    state.setPhase("sending");
    try {
      const body = submissionBody(state, state.photo, link.licenceVersion);
      state.setResult(await submitContribution(client, { ...link, body }));
      state.setPhase("done");
    } catch (error) {
      const failure = contributionFailure(error);
      if (failure.outdatedVersion !== undefined) {
        state.setAccepted(false);
        link.onLicenceOutdated();
      }
      state.setFailure(failure);
      state.setPhase("edit");
    }
  };
}

/** Upload one photo, mark it with the W35 canvas and history, accept the licence and send. */
export function useContribution(link: ContributionLink) {
  const state = useContributionState();
  const restart = () => {
    state.setPhoto(undefined);
    state.setResult(undefined);
    state.setAccepted(false);
    state.setFailure(undefined);
    state.setPhase("choose");
  };
  return { ...state, choose: useChoose(state, link), send: useSend(state, link), restart };
}

export type ContributionModel = ReturnType<typeof useContribution>;
