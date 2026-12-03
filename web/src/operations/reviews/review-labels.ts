import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
const ACTION_KEYS = {
  accept: "reviews.workspace.accept",
  void: "reviews.workspace.void",
  open_incident: "reviews.workspace.openIncident",
} as const satisfies Record<Schemas["ReviewDecisionActionEnum"], MessageKey>;
const STATE_KEYS = {
  pending: "reviews.workspace.pending",
  accepted: "reviews.workspace.accepted",
  voided: "status.label.voided",
} as const satisfies Record<Schemas["ReviewDecisionStateEnum"], MessageKey>;
export function reviewActionKey(action: Schemas["ReviewDecisionActionEnum"]): MessageKey {
  return ACTION_KEYS[action];
}
export function reviewStateKey(state: Schemas["ReviewDecisionStateEnum"]): MessageKey {
  return STATE_KEYS[state];
}
