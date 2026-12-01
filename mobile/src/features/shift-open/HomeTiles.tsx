import {
  Bug,
  DoorClosed,
  Fuel,
  Package,
  QrCode,
  Repeat,
  Siren,
  TriangleAlert,
  Users,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { MessageKey } from "@wolbachia/i18n";
import { useSyncExternalStore } from "react";
import { View } from "react-native";

import { useServices } from "../../app/services-context.ts";

import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import type { Route } from "../../navigation/routes.ts";
import { ActionGrid } from "../../ui/ActionGrid.tsx";
import type { ActionTileTone } from "../../ui/ActionTile.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { isClosedLock, lockReasonKey } from "./home-lock.ts";
import type { HomeLock } from "./home-lock.ts";

interface HomeTilesProps {
  /** A local shift that allows capture exists (same rule the old P3 entries used). */
  readonly canCapture: boolean;
  /** The motorcycle can be changed (capture open, or only a severe replacement blocks it). */
  readonly canChange: boolean;
  /** The shift is open (or closed on the phone): Cerrar día opens its flow or summary. */
  readonly hasShift: boolean;
  /** Why the capture tiles are off; drives the single notice and the line under each tile. */
  readonly lock: HomeLock;
}

/** Which local fact enables a tile: a capture-ready shift, any shift, or always. */
type Gate = "capture" | "change" | "shift" | "always";

interface TileSpec {
  readonly icon: LucideIcon;
  readonly labelKey: MessageKey;
  readonly route: Route;
  readonly gate: Gate;
  readonly tone?: ActionTileTone;
}

const TILES: readonly TileSpec[] = [
  { icon: QrCode, labelKey: "courier.tile.scan", route: { name: "qrScanner" }, gate: "capture" },
  {
    icon: Bug,
    labelKey: "courier.tile.ovitrap",
    route: { name: "ovitrapCapture" },
    gate: "capture",
  },
  {
    icon: Package,
    labelKey: "courier.tile.supplies",
    route: { name: "supplyReceipt" },
    gate: "capture",
  },
  { icon: Fuel, labelKey: "courier.tile.fuel", route: { name: "fuel" }, gate: "capture" },
  {
    icon: Repeat,
    labelKey: "courier.tile.changeMoto",
    route: { name: "motorcycleChange" },
    gate: "change",
  },
  {
    icon: TriangleAlert,
    labelKey: "courier.tile.incident",
    route: { name: "incidents" },
    gate: "always",
  },
  {
    icon: DoorClosed,
    labelKey: "courier.tile.closeDay",
    route: { name: "closeShift" },
    gate: "shift",
  },
  {
    icon: Siren,
    labelKey: "courier.tile.emergency",
    route: { name: "emergency" },
    gate: "always",
    tone: "danger",
  },
];

const COMMUNITY_PERMISSION = "community_activity.read";

/** "Actividad comunitaria": only for users who hold the community permission (promoter, courier). */
const COMMUNITY_TILE: TileSpec = {
  icon: Users,
  labelKey: "courier.flow.community.tile",
  route: { name: "communityActivity" },
  gate: "always",
};

/** One short line under a disabled tile: what is missing, in plain words. */
function lockedHintKey(gate: Gate, lock: HomeLock): MessageKey {
  if (gate === "shift")
    return isClosedLock(lock) ? "courier.tile.closeDayDone" : "courier.tile.lockedNoShift";
  if (isClosedLock(lock)) return "courier.tile.lockedClosed";
  return lock.kind === "blocked" ? "courier.tile.lockedBlocked" : "courier.tile.lockedNoShift";
}

interface TileContext {
  readonly t: (key: MessageKey) => string;
  readonly push: (route: Route) => void;
  readonly isOpen: Readonly<Record<Gate, boolean>>;
  readonly lock: HomeLock;
}

function tileItem(spec: TileSpec, { t, push, isOpen, lock }: TileContext) {
  return {
    key: spec.labelKey,
    icon: spec.icon,
    label: t(spec.labelKey),
    tone: spec.tone,
    disabled: !isOpen[spec.gate],
    hint: isOpen[spec.gate] ? undefined : t(lockedHintKey(spec.gate, lock)),
    onPress: () => {
      push(spec.route);
    },
  };
}

/** "Otras acciones" grid of Mi día: two tiles per row, emergency always available. */
export function HomeTiles({ canCapture, canChange, hasShift, lock }: HomeTilesProps) {
  const t = useT();
  const { push } = useNavigation();
  const { auth } = useServices();
  const { profile } = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const canSeeCommunity = profile?.permissions.includes(COMMUNITY_PERMISSION) ?? false;
  const isOpen: Readonly<Record<Gate, boolean>> = {
    capture: canCapture,
    change: canChange,
    shift: hasShift,
    always: true,
  };
  const reasonKey = canCapture ? null : lockReasonKey(lock);
  const specs = canSeeCommunity ? [...TILES, COMMUNITY_TILE] : TILES;
  const items = specs.map((spec) => tileItem(spec, { t, push, isOpen, lock }));
  return (
    <View className="gap-3">
      <AppText variant="bodyStrong" tone="secondary" accessibilityRole="header">
        {t("courier.home.tools")}
      </AppText>
      {reasonKey ? <InfoNotice message={t(reasonKey)} /> : null}
      <ActionGrid items={items} />
    </View>
  );
}
