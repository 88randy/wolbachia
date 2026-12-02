import { useTranslation } from "react-i18next";
import { Inbox } from "../components/kit/Inbox";
import { StatusStrip } from "../components/kit/StatusStrip";

/** The area-home template: status strip with an exception badge, then the compact inbox. */
export function GalleryHome() {
  const { t } = useTranslation();
  const lots = { to: "/inventory/lots" } as const;
  return (
    <>
      <StatusStrip
        label={t("kit.gallery.home")}
        stages={[
          { id: "a", label: t("hub.invHome.warehouse"), value: 128, link: lots },
          {
            id: "b",
            label: t("hub.invHome.transit"),
            value: 6,
            link: lots,
            badge: {
              tone: "warning",
              label: t("hub.invHome.openDiscrepancies", { count: 2 }),
              link: lots,
            },
          },
          { id: "c", label: t("hub.invHome.couriers"), value: 14, link: lots },
          { id: "d", label: t("hub.invHome.used"), value: undefined, link: lots },
        ]}
      />
      <Inbox
        title={t("hub.invHome.inbox")}
        kinds={[{ id: "receive", label: t("hub.invHome.kindReceive") }]}
        isLoading={false}
        viewAll={lots}
        items={[
          {
            id: "1",
            kind: "receive",
            tone: "info",
            code: "T-0042",
            title: t("hub.invHome.toReceive"),
            action: { label: t("hub.invHome.kindReceive"), link: lots },
          },
        ]}
      />
    </>
  );
}
