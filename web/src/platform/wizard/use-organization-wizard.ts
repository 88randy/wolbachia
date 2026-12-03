import { ApiError, unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import { checkAvailability } from "../platform-queries";
import type { ProvisionResponse } from "../platform-queries";
import { usePlatformAction, usePlatformScope } from "../use-platform";
import {
  initialDraft,
  STEP_COUNT,
  stepOfServerField,
  toProvisionBody,
  validateStep,
} from "./wizard-draft";
import type { DraftErrors, OrganizationDraft } from "./wizard-draft";

type Client = ReturnType<typeof usePlatformScope>["client"];

/** The server is the final word on a unique slug (step 1) or username (step 4). */
async function uniqueErrors(
  client: Client,
  step: number,
  draft: OrganizationDraft,
): Promise<DraftErrors> {
  if (step !== 1 && step !== 4) return {};
  try {
    const answer = await checkAvailability(
      client,
      step === 1 ? { slug: draft.slug } : { username: draft.username },
    );
    if (step === 1 && answer.slug_available === false) return { slug: "platform.field.slugTaken" };
    if (step === 4 && answer.username_available === false)
      return { username: "platform.field.usernameTaken" };
  } catch {
    // An unavailable check never blocks: the create call validates again.
  }
  return {};
}

/** The field the server refused on create, mapped to its step and message. */
function serverErrorOf(error: unknown) {
  if (!(error instanceof ApiError)) return undefined;
  const [field, list] = Object.entries(error.envelope?.fields ?? {})[0] ?? [];
  if (!field || !list?.[0]) return undefined;
  return stepOfServerField(field, list[0].code);
}

function useCreateOrganization() {
  const { client } = usePlatformScope();
  return usePlatformAction({
    run: async (body: OrganizationDraft, signal) =>
      unwrap(
        await client.POST("/api/v1/platform/organizations/", {
          body: toProvisionBody(body),
          signal,
        }),
      ),
  });
}

function useWizardState() {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<OrganizationDraft>(initialDraft);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [isChecking, setIsChecking] = useState(false);
  const [created, setCreated] = useState<ProvisionResponse | null>(null);
  return {
    step,
    setStep,
    draft,
    setDraft,
    errors,
    setErrors,
    isChecking,
    setIsChecking,
    created,
    setCreated,
  };
}

/** "Nueva organización": five steps (local checks, then the server's uniqueness), then create. */
export function useOrganizationWizard() {
  const { client } = usePlatformScope();
  const state = useWizardState();
  const create = useCreateOrganization();
  const { step, draft } = state;
  const next = async () => {
    const local = validateStep(step, draft);
    if (Object.keys(local).length > 0) {
      state.setErrors(local);
    } else if (step === STEP_COUNT) {
      create.submit(draft, state.setCreated);
    } else {
      state.setIsChecking(true);
      const remote = await uniqueErrors(client, step, draft);
      state.setIsChecking(false);
      if (Object.keys(remote).length > 0) state.setErrors(remote);
      else state.setStep(step + 1);
    }
  };
  return {
    ...state,
    create,
    next,
    serverError: serverErrorOf(create.error),
    isLast: step === STEP_COUNT,
  };
}

export type OrganizationWizard = ReturnType<typeof useOrganizationWizard>;
