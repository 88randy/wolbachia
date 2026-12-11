import { Camera, Flashlight, FlashlightOff, QrCode, Settings } from "lucide-react-native";
import type { MessageKey } from "@wolbachia/i18n";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import type { M07Model } from "./use-m-07.ts";

const MESSAGE: Readonly<Record<NonNullable<M07Model["cameraError"]>, MessageKey>> = {
  denied: "field.scan.cameraAsk",
  blocked: "field.scan.cameraDenied",
  cameraFailed: "field.scan.cameraFailed",
};

function CameraProblem({
  model,
  error,
}: {
  readonly model: M07Model;
  readonly error: NonNullable<M07Model["cameraError"]>;
}) {
  const t = useT();
  return (
    <>
      <InfoNotice tone="warning" message={t(MESSAGE[error])} />
      {error === "blocked" ? (
        <SecondaryButton
          icon={Settings}
          label={t("field.scan.openSettings")}
          onPress={model.settings}
        />
      ) : (
        <SecondaryButton
          icon={error === "denied" ? Camera : QrCode}
          label={t(error === "denied" ? "field.scan.allowCamera" : "field.scan.again")}
          disabled={model.isBusy || model.isRequesting}
          onPress={() => {
            void model.start();
          }}
        />
      )}
    </>
  );
}

/** Torch and camera problems; every problem has the button that fixes it. */
export function CameraControls({ model }: { readonly model: M07Model }) {
  const t = useT();
  const { cameraError } = model;
  return (
    <>
      {cameraError ? <CameraProblem model={model} error={cameraError} /> : null}
      {model.isCameraVisible ? (
        <SecondaryButton
          icon={model.isTorchOn ? FlashlightOff : Flashlight}
          label={t(model.isTorchOn ? "field.scan.torchOff" : "field.scan.torchOn")}
          onPress={() => {
            model.setTorch(!model.isTorchOn);
          }}
        />
      ) : null}
    </>
  );
}
