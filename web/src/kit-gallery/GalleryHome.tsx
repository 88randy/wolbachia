import { useTranslation } from "react-i18next";
import { Inbox } from "../components/kit/Inbox";
import { StatusStrip } from "../components/kit/StatusStrip";
import type { Stage } from "../components/kit/StatusStrip";

const LOTS = { to: "/inventory/lots" } as const;

function useSampleStages(): Stage[] {
  const { t } = useTranslation();
  const stage = (id: string, label: string, value: number, unit: string): Stage => ({
    id,
    label,
    value,
    unit,
    link: LOTS,
  });
  return [
    stage("a", t("hub.invHome.warehouse"), 128, t("hub.invHome.unitLots")),
    {
      ...stage("b", t("hub.invHome.transit"), 6, t("hub.invHome.unitTransfers")),
      badge: {
        tone: "warning",
        count: 2,
        label: t("hub.invHome.openDiscrepancies", { count: 2 }),
        link: LOTS,
      },
    },
    stage("c", t("hub.invHome.couriers"), 14, t("hub.invHome.unitDeliveries")),
    {
      ...stage("d", t("hub.invHome.used"), 0, t("hub.invHome.unitWriteOffs")),
      unavailable: t("hub.invHome.returnsUnavailable"),
    },
  ];
}

/** The area-home template: compact status strip with an exception badge, then the inbox. */
export function GalleryHome() {
  const { t } = useTranslation();
  return (
    <>
      <StatusStrip label={t("kit.gallery.home")} stages={useSampleStages()} />
      <Inbox
        title={t("hub.invHome.inbox")}
        kinds={[{ id: "receive", label: t("hub.invHome.kindReceive") }]}
        isLoading={false}
        viewAll={LOTS}
        items={[
          {
            id: "1",
            kind: "receive",
            tone: "info",
            code: "T-0042",
            title: t("hub.invHome.toReceive"),
            action: { label: t("hub.invHome.kindReceive"), link: LOTS },
          },
        ]}
      />
    </>
  );
}
