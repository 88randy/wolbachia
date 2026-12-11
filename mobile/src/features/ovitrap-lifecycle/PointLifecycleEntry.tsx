import { MoveRight, Replace, Trash2 } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import type { M08Model } from "../ovitrap-check/use-m-08.ts";

interface Target {
  readonly ovitrapId: string;
  readonly manualCapture: boolean;
}

const ACTIONS = [
  { icon: Replace, label: "field.lifecycle.kind.replace", name: "ovitrapReplace" },
  { icon: MoveRight, label: "field.lifecycle.kind.relocate", name: "ovitrapRelocate" },
  { icon: Trash2, label: "field.lifecycle.kind.remove", name: "ovitrapRemove" },
] as const;

function LifecycleActions({ ovitrapId, manualCapture }: Target) {
  const t = useT();
  const { push } = useNavigation();
  return (
    <>
      <AppText variant="bodyStrong" tone="secondary">
        {t("field.capture.moreActions")}
      </AppText>
      {ACTIONS.map((action) => (
        <SecondaryButton
          key={action.name}
          icon={action.icon}
          label={t(action.label)}
          onPress={() => {
            push({ name: action.name, ovitrapId, manualCapture });
          }}
        />
      ))}
    </>
  );
}

/** After a capture: replace this trap, ask to move it, or retire it. */
export function PointLifecycleEntry({ model }: { readonly model: M08Model }) {
  const draft = model.state?.draft;
  const ovitrapId = model.state?.lifecycleTargetId;
  if (!model.state || !ovitrapId || !draft?.point) return null;
  if (draft.mode !== "check" && !model.state.event) return null;
  return <LifecycleActions ovitrapId={ovitrapId} manualCapture={draft.manualCapture} />;
}
