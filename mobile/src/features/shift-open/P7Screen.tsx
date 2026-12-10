import type { MessageKey } from "@wolbachia/i18n";
import { Play, RotateCw, ShieldAlert } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { DepartureSummary } from "./DepartureSummary.tsx";
import { OpenFrame } from "./OpenFrame.tsx";
import { OpenedShift } from "./OpenedShift.tsx";
import { isMapReady } from "./domain.ts";
import type { ShiftSnapshot } from "./service.ts";
import type { M04Model } from "./use-m-04.ts";
import { useMapReady } from "./use-map-ready.ts";

const MAP_ERRORS: Readonly<Record<string, MessageKey>> = {
  map_verification_failed: "field.open.mapVerificationFailed",
  map_storage_full: "field.open.mapStorageFull",
};

/** The blocked step names the day quadrants no verified extract covers (#461). */
function gateMessage(t: ReturnType<typeof useT>, state: ShiftSnapshot): string | null {
  const gate = state.gate;
  if (gate === null || gate === "severe") return null;
  if (gate === "recover") return t("field.open.recoveryGate");
  const missing = state.map?.missing ?? [];
  if (gate === "map" && missing.length > 0)
    return t("field.open.mapMissing", { quadrants: missing.join(", ") });
  return t(`field.open.gate.${gate}`);
}

function MapRetry({ model }: { readonly model: M04Model }) {
  const t = useT();
  return (
    <SecondaryButton
      icon={RotateCw}
      label={t("field.action.retry")}
      disabled={model.isBusy}
      onPress={() => {
        void model.run(() => model.service.prepareMap());
      }}
    />
  );
}

/** Why departure is blocked, why the map failed (by code) and the retry. */
function DepartureNotices({
  model,
  state,
}: {
  readonly model: M04Model;
  readonly state: ShiftSnapshot;
}) {
  const t = useT();
  const gateNotice = gateMessage(t, state);
  const isMapFailed = state.map?.status === "failed" && !isMapReady(state.map);
  const mapError = isMapFailed ? MAP_ERRORS[state.map.error ?? ""] : undefined;
  return (
    <>
      {state.gate === "severe" ? (
        <InfoNotice tone="danger" message={t("field.open.severeNotice")} />
      ) : null}
      {gateNotice === null ? null : <InfoNotice tone="warning" message={gateNotice} />}
      {mapError === undefined ? null : <InfoNotice tone="warning" message={t(mapError)} />}
      {isMapFailed ? <MapRetry model={model} /> : null}
    </>
  );
}

/** Step 4 of 4: summary and "Salir". The offline map gets ready by itself; a severe fault blocks. */
export function P7Screen({ model }: { readonly model: M04Model }) {
  const t = useT();
  useMapReady(model);
  const state = model.state;
  if (!state) return null;
  if (state.opening) return <OpenedShift model={model} state={state} />;
  const isSevere = state.gate === "severe";
  return (
    <OpenFrame
      model={model}
      step="maps"
      footer={
        <PrimaryButton
          tone={isSevere ? "danger" : "default"}
          icon={isSevere ? ShieldAlert : Play}
          label={t(isSevere ? "field.open.recordSevere" : "field.open.go")}
          disabled={model.isBusy || (state.gate !== null && !isSevere)}
          isLoading={model.isBusy}
          onPress={() => {
            void model.run(() => model.service.open());
          }}
        />
      }
    >
      <StepQuestion title={t("field.open.readyQuestion")} hint={t("field.open.readyHint")} />
      <DepartureSummary state={state} />
      <DepartureNotices model={model} state={state} />
    </OpenFrame>
  );
}
