import { CircleCheck, Repeat } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { BigActionCard } from "../../ui/BigActionCard.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { ChangeOutcome } from "./ChangeOutcome.tsx";
import type { ChangeState } from "./service.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** The answer for the change and, separately, for its report: neither borrows the other's result. */
function Outcomes({ state }: { readonly state: ChangeState }) {
  const { change, incident, current } = state;
  return (
    <>
      {change ? (
        <ChangeOutcome
          event={change}
          kind="change"
          title="motoChange.saved.change"
          current={current}
        />
      ) : null}
      {incident ? (
        <ChangeOutcome
          event={incident}
          kind="incident"
          title="motoChange.saved.incident"
          current={current}
        />
      ) : null}
    </>
  );
}

/** After Save: the motorcycle now in use and the outcome of each event. */
export function ChangeSaved({
  model,
  state,
}: {
  readonly model: ChangeModel;
  readonly state: ChangeState;
}) {
  const t = useT();
  return (
    <ScreenScaffold
      header={<AppHeader title={t("motoChange.screen.title")} />}
      footer={
        <PrimaryButton
          icon={Repeat}
          label={t("motoChange.saved.again")}
          disabled={model.isBusy || !state.canChange}
          onPress={() => {
            void model.begin();
          }}
        />
      }
    >
      <BigActionCard icon={CircleCheck} title={t("motoChange.saved.title")} body={state.current} />
      <Outcomes state={state} />
    </ScreenScaffold>
  );
}
