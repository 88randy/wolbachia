import { LockKeyhole, RotateCw } from "lucide-react-native";
import type { MessageKey } from "@wolbachia/i18n";
import { useT } from "../../i18n/I18nProvider.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import type { M09Model } from "./use-m-09.ts";

type State = NonNullable<M09Model["state"]>;

function blockedMessage(state: State | null): MessageKey {
  if (state?.isShiftBlocked) return "field.lifecycle.needShift";
  if (state?.recovery) return "field.lifecycle.recoveryBlocked";
  if (state?.frameState === "closed") return "field.lifecycle.weekClosed";
  if (state?.isScopeBlocked) return "field.lifecycle.notYours";
  return "field.lifecycle.cannotStart";
}

/** The action cannot start right now: one sentence about why, and one way to try again. */
export function LifecycleBlocked({
  model,
  retry,
}: {
  readonly model: M09Model;
  readonly retry: () => void;
}) {
  const t = useT();
  const state = model.state;
  const message = blockedMessage(state);
  return (
    <>
      <EmptyState
        icon={LockKeyhole}
        title={t(message)}
        message={t("field.lifecycle.blockedHint")}
        actionLabel={t("field.action.retry")}
        actionIcon={RotateCw}
        onAction={retry}
      />
      {state?.catalogChanged ? (
        <InfoNotice tone="warning" message={t("field.lifecycle.listChanged")} />
      ) : null}
    </>
  );
}
