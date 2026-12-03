import { RotateCw } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import type { CommunityModel } from "./use-community.ts";

/** Loading, "needs one download" and "using the last copy": the states around the form. */
export function CommunityNotices({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  const hasOptions = model.options !== null;
  if (model.phase === "failed")
    return <InfoNotice tone="danger" message={t("mobile.community.errorScope")} />;
  if (!hasOptions && (model.phase === "loading" || model.refresh === "refreshing"))
    return (
      <>
        <Skeleton />
        <Skeleton />
        <Skeleton isShort />
      </>
    );
  if (!hasOptions)
    return (
      <>
        <InfoNotice tone="warning" message={t("courier.flow.community.needsSignal")} />
        <SecondaryButton
          icon={RotateCw}
          label={t("common.actions.retry")}
          onPress={() => {
            void model.download();
          }}
        />
      </>
    );
  if (model.refresh === "failed")
    return <InfoNotice tone="info" message={t("mobile.community.staleCopy")} />;
  return null;
}
