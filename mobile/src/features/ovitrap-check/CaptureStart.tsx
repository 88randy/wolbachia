import { MapPinPlus, ScanLine } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { ActionGrid } from "../../ui/ActionGrid.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import type { M08Model } from "./use-m-08.ts";

function startPlace(model: M08Model): void {
  void model.run(() => model.service.startPlace(null), { eventId: null, startsCapture: true });
}

type Translate = ReturnType<typeof useT>;
type GridItems = Parameters<typeof ActionGrid>[0]["items"];

function placeItem(model: M08Model, t: Translate, disabled: boolean): GridItems[number] {
  return {
    key: "place",
    icon: MapPinPlus,
    label: t("field.capture.place"),
    hint: t("field.capture.placeHint"),
    disabled,
    onPress: () => {
      startPlace(model);
    },
  };
}

function StartGrid({ model }: { readonly model: M08Model }) {
  const t = useT();
  const { push } = useNavigation();
  const disabled = model.isBusy || model.state?.canStartCapture !== true;
  return (
    <ActionGrid
      items={[
        placeItem(model, t, disabled),
        {
          key: "check",
          icon: ScanLine,
          label: t("field.capture.check"),
          hint: t("field.capture.checkHint"),
          disabled,
          onPress: () => {
            push({ name: "ovitrapScanner", target: "ovitrap", eventId: null });
          },
        },
      ]}
    />
  );
}

/** Nothing started: "Colocar" a new ovitrap or "Revisar" one by scanning its QR. */
export function CaptureStart({ model }: { readonly model: M08Model }) {
  const t = useT();
  return (
    <ScreenScaffold header={<AppHeader title={t("field.capture.title")} />}>
      {model.errorKey ? <InfoNotice tone="warning" message={t(model.errorKey)} /> : null}
      <StepQuestion title={t("field.capture.startQuestion")} />
      <StartGrid model={model} />
    </ScreenScaffold>
  );
}
