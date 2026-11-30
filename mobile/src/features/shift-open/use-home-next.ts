import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import type { MessageKey } from "@wolbachia/i18n";
import { homeLock, lockReasonKey } from "./home-lock.ts";
import { homeNext } from "./home-next.ts";
import type { HomeNext } from "./home-next.ts";
import type { M04Model } from "./use-m-04.ts";
import type { TranslateParams } from "../../i18n/translate.ts";
import type { Route } from "../../navigation/routes.ts";
import { useRecoveryParams } from "./use-recovery-params.ts";

export interface HomeNextModel {
  readonly next: HomeNext;
  /** Opens the next step; null when there is nothing to do. */
  readonly go: (() => void) | null;
  /** The real reason when the next step is a blocker; replaces the card body. */
  readonly reasonKey: MessageKey | null;
  readonly reasonParams?: TranslateParams;
  readonly actionKey?: MessageKey;
}

function blockedReason(next: HomeNext, model: M04Model): MessageKey | null {
  if (next !== "blocked") return null;
  return model.state?.gate === "recover"
    ? "field.open.recoveryBlocked"
    : lockReasonKey(homeLock(model.state));
}

function blockedAction(model: M04Model, push: (route: Route) => void): (() => void) | null {
  if (model.state?.gate === "recover")
    return () => {
      push({ name: "closeShift" });
    };
  if (model.state?.gate === "map")
    return () => {
      void model.run(() => model.service.prepareMap());
    };
  return null;
}

function useOpeningStarter(model: M04Model): (isRejected: boolean) => void {
  const { push } = useNavigation();
  return (isRejected) => {
    void model
      .run(() => (isRejected ? model.service.restartRejected() : model.service.start()))
      .then((ok) => {
        if (ok) push({ name: "openShift" });
      });
  };
}

/** The single next action of the home screen, reusing the existing P3 start/resume/retry rules. */
export function useHomeNext(model: M04Model): HomeNextModel {
  const { push } = useNavigation();
  const next = homeNext(model.state);
  const reasonParams = useRecoveryParams(model.state?.recoveryShift);
  const startOpening = useOpeningStarter(model);
  const start = () => {
    startOpening(false);
  };
  const retry = () => {
    startOpening(true);
  };
  const actions: Readonly<Record<HomeNext, (() => void) | null>> = {
    openShift: start,
    resume: start,
    retry,
    recover: retry,
    blocked: blockedAction(model, push),
    route: () => {
      push({ name: "day" });
    },
    loading: null,
    closed: start,
  };
  const reasonKey = blockedReason(next, model);
  const actionKey =
    reasonKey === "field.open.recoveryBlocked" ? "courier.tile.closeDay" : undefined;
  return { next, go: actions[next], reasonKey, reasonParams, actionKey };
}
