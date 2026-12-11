import { Check } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { CommunityDone } from "./CommunityDone.tsx";
import { CommunityForm } from "./CommunityForm.tsx";
import { CommunityNotices } from "./CommunityNotices.tsx";
import { useCommunity, type CommunityModel } from "./use-community.ts";

function CommunityFooter({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  return (
    <PrimaryButton
      icon={Check}
      label={t("courier.flow.community.send")}
      isLoading={model.isSaving}
      disabled={!model.canSave}
      onPress={() => {
        void model.submit();
      }}
    />
  );
}

/** P25: register a community activity (type, block, attendance total, agreements) with no signal. */
export function CommunityScreen() {
  const t = useT();
  const model = useCommunity();
  if (model.savedEvent !== null)
    return <CommunityDone event={model.savedEvent} onAnother={model.startAnother} />;
  return (
    <ScreenScaffold
      header={
        <AppHeader
          title={t("courier.flow.community.title")}
          subtitle={t("courier.flow.community.subtitle")}
        />
      }
      footer={<CommunityFooter model={model} />}
    >
      <CommunityNotices model={model} />
      <CommunityForm model={model} />
      {model.errorKey ? <InfoNotice tone="danger" message={t(model.errorKey)} /> : null}
    </ScreenScaffold>
  );
}
