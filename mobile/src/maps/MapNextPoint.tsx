import { useT } from "../i18n/I18nProvider.tsx";
import { Button } from "../ui/Button.tsx";
import type { MapPoint } from "./map-types.ts";

/** Every task identity, including co-located actions, is reachable without a map gesture. */
export function MapNextPoint({
  points,
  selectedId,
  onSelect,
}: {
  readonly points: readonly MapPoint[];
  readonly selectedId: string | null;
  readonly onSelect?: (id: string) => void;
}) {
  const t = useT();
  if (points.length === 0 || !onSelect) return null;
  const index = points.findIndex((point) => point.id === selectedId);
  const next = points[(index + 1) % points.length];
  return (
    <Button
      label={t("mobile.map.nextPoint")}
      variant="text"
      onPress={() => {
        if (next) onSelect(next.id);
      }}
    />
  );
}
