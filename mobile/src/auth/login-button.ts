import type { MessageKey } from "@wolbachia/i18n";

interface LoginButtonInput {
  readonly isOnline: boolean;
  /** The user's own action (login, cleanup retry) is running. */
  readonly isBusy: boolean;
  readonly isCleanupRetry: boolean;
  /** The previous session still owes its final upload; a new login must wait for it. */
  readonly isFinalUploadPending: boolean;
  readonly hasCredentials: boolean;
}
interface LoginButtonState {
  readonly labelKey: MessageKey;
  readonly hintKey: MessageKey | null;
  readonly isLoading: boolean;
  readonly disabled: boolean;
}

/**
 * A wait that needs the network is never a spinner labelled "Saving": the final upload of the
 * ended session shows what is pending and why (offline), and the spinner is only for the user's
 * own running action.
 */
export function loginButtonState(input: LoginButtonInput): LoginButtonState {
  if (input.isCleanupRetry)
    return {
      labelKey: "common.actions.retry",
      hintKey: null,
      isLoading: input.isBusy,
      disabled: false,
    };
  if (input.isFinalUploadPending)
    return {
      labelKey: "mobile.login.sendingLast",
      hintKey: input.isOnline ? "mobile.login.sendingLastHint" : "mobile.login.sendingLastOffline",
      isLoading: false,
      disabled: true,
    };
  return {
    labelKey: input.isOnline ? "mobile.login.enter" : "mobile.login.waitingSignal",
    hintKey: null,
    isLoading: input.isBusy,
    disabled: !input.isOnline || !input.hasCredentials,
  };
}
