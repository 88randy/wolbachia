import { TriangleAlert } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { SectionTitle } from "../../ui/SectionTitle.tsx";
import { CommunityIncidentChoices } from "./CommunityIncidentChoices.tsx";
import type { CommunityModel } from "./use-community.ts";

/** A complaint can point at an incident this courier already reported; no resident is recorded. */
export function CommunityIncidentLink({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  const { push } = useNavigation();
  return (
    <>
      <SectionTitle title={t("mobile.community.incidentTitle")} />
      <AppText variant="caption" tone="secondary">
        {t("mobile.community.incidentBody")}
      </AppText>
      <CommunityIncidentChoices model={model} />
      <SecondaryButton
        icon={TriangleAlert}
        label={t("mobile.community.reportIncident")}
        onPress={() => {
          push({ name: "incidents" });
        }}
      />
    </>
  );
}
