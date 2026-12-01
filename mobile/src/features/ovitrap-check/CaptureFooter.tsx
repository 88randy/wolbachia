import type { MessageKey } from "@wolbachia/i18n";
import { ArrowRight, Save } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import type { CaptureProps } from "./model.ts";
import type { useCaptureFlow } from "./use-capture-flow.ts";
import { saveGate } from "./validation.ts";

const HINTS: Readonly<Record<string, MessageKey>> = {
  point: "field.hint.pickPoint",
  label: "field.hint.scanLabel",
  photo: "field.hint.takePhoto",
  prepare: "field.hint.checkSteps",
};
function isSaveBlocked({ model, draft }: CaptureProps): boolean {
  if (model.state?.isScopeBlocked || model.state?.isBagReserved) return true;
  if (model.state?.repeat && !draft.replacesEventId) return true;
  return saveGate(draft, new Date()) !== null;
}

/** The one button of a capture page: "Siguiente", or "Guardar" on the last page. */
export function CaptureFooter(
  props: CaptureProps & { readonly flow: ReturnType<typeof useCaptureFlow> },
) {
  const { model, draft, flow } = props;
  const t = useT();
  if (flow.isLast)
    return (
      <PrimaryButton
        icon={Save}
        label={t("field.capture.save")}
        isLoading={model.isBusy}
        disabled={model.isBusy || isSaveBlocked(props)}
        onPress={() => {
          void model.run(() => model.service.save(draft.eventId), { eventId: draft.eventId });
        }}
      />
    );
  return (
    <PrimaryButton
      icon={ArrowRight}
      label={t("field.action.next")}
      disabled={model.isBusy || !flow.isDone}
      disabledReason={t(HINTS[flow.page] ?? "field.hint.answerStep")}
      onPress={flow.next}
    />
  );
}
