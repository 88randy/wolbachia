import type { Schemas } from "@wolbachia/api-client";
import type { TableState } from "../data-table/table-types";
import { invalidServiceField, clearanceReason } from "./fleet-operation";
import { isEvidenceFile } from "./fleet-evidence";
import type { FleetDraft } from "./fleet-drafts";
import { permitted, ready } from "./fleet-draft-context";
import type { Context } from "./fleet-draft-context";

export function openDraft(
  context: Context,
  source?: { fault: Schemas["Incident"]; state: TableState },
) {
  const record = ready(context);
  if (!record) return;
  const draft: FleetDraft = {
    intent: context.store.nextIntent(),
    kind: source ? "clear" : "service",
    motorcycle: record.id,
    center: record.center,
    revision: record.revision,
    values: {},
    files: [],
    phase: "idle",
    ...(source ? { fault: source.fault, sourceState: source.state } : {}),
  };
  if (source && (source.fault.motorcycle !== record.id || source.fault.is_cleared)) return;
  if (!permitted(context.scope, draft)) return;
  context.setSaved(false);
  context.store.write(draft);
}
export function changeValue(context: Context, field: string, value: string) {
  const draft = context.store.read();
  if (
    !draft ||
    draft.phase !== "idle" ||
    draft.failure === "uncertain" ||
    !permitted(context.scope, draft)
  )
    return;
  context.store.patch(draft.intent, (previous) => ({
    ...previous,
    values: { ...previous.values, [field]: value },
    invalidFields: {
      ...previous.invalidFields,
      [field]:
        previous.invalidFields?.[field] === true &&
        fieldInvalid(context, previous, { name: field, value }),
    },
  }));
}
function fieldInvalid(context: Context, draft: FleetDraft, field: { name: string; value: string }) {
  if (draft.kind === "service") return invalidServiceField(field.name, field.value);
  try {
    clearanceReason(field.value, context.limits);
    return false;
  } catch {
    return true;
  }
}
export function validateField(context: Context, field: string) {
  const draft = context.store.read();
  if (!draft || draft.phase !== "idle") return;
  context.store.patch(draft.intent, (previous) => ({
    ...previous,
    invalidFields: {
      ...previous.invalidFields,
      [field]: fieldInvalid(context, previous, {
        name: field,
        value: previous.values[field] ?? "",
      }),
    },
  }));
}
export function selectFiles(context: Context, files: File[]) {
  const draft = context.store.read();
  if (
    !draft ||
    draft.kind !== "clear" ||
    draft.phase !== "idle" ||
    draft.failure === "uncertain" ||
    !permitted(context.scope, draft)
  )
    return;
  const invalid = files.length > 50 || files.some((file) => !isEvidenceFile(file));
  context.store.patch(draft.intent, (previous) => ({
    ...previous,
    files: files.length > 50 ? [] : files.map((file) => ({ file, clientId: crypto.randomUUID() })),
    evidenceFailed: false,
    evidenceInvalid: invalid,
  }));
}
