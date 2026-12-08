import { useTranslation } from "react-i18next";
import { AreaHome } from "../components/kit/AreaHome";
import { Inbox } from "../components/kit/Inbox";
import { StatusStrip } from "../components/kit/StatusStrip";
import { InventoryCommandBar } from "./hub/InventoryCommandBar";
import { useHomeInbox, useHomeStages } from "./hub/use-home-model";
import { useInventoryHome } from "./hub/use-inventory-home";

/** Inventory home (issue 445) on the area-home template: command bar, material flow strip, pending inbox. */
export function InventoryHome() {
  const { t } = useTranslation();
  const data = useInventoryHome();
  const stages = useHomeStages(data);
  const items = useHomeInbox(data);
  const isLoading =
    data.toReceive.isLoading ||
    data.discrepancies.isLoading ||
    data.returns.isLoading ||
    data.toLabel.isLoading;
  return (
    <AreaHome
      title={t("inventory.page.home")}
      description={t("hub.inventory.description")}
      commandBar={<InventoryCommandBar />}
      strip={<StatusStrip label={t("kit.strip.label")} stages={stages} />}
    >
      <Inbox
        title={t("hub.invHome.inbox")}
        kinds={[
          { id: "receive", label: t("hub.invHome.kindReceive") },
          { id: "dispatch", label: t("hub.invHome.kindDispatch") },
          { id: "resolve", label: t("hub.invHome.kindResolve") },
          { id: "accept", label: t("hub.invHome.kindAccept") },
          { id: "print", label: t("hub.invHome.kindPrint") },
          { id: "confirm", label: t("hub.invHome.kindConfirm") },
        ]}
        items={items}
        isLoading={isLoading}
        viewAll={{ to: "/inventory/transfers" }}
      />
    </AreaHome>
  );
}
