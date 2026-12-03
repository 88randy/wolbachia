import { ArrowLeft, Plus } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";

export function CommunityDoneActions({ onAnother }: { readonly onAnother: () => void }) {
  const t = useT();
  const { popToRoot } = useNavigation();
  return (
    <>
      <PrimaryButton
        icon={ArrowLeft}
        label={t("courier.flow.community.back")}
        onPress={popToRoot}
      />
      <SecondaryButton
        icon={Plus}
        label={t("courier.flow.community.another")}
        onPress={onAnother}
      />
    </>
  );
}
