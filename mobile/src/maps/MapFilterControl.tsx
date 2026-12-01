import { useState } from "react";
import { MapFilterButton } from "./MapFilterButton.tsx";
import { MapFilterSheet } from "./MapFilterSheet.tsx";
import type { MapPoint } from "./map-types.ts";
import type { TaskMapModel } from "./use-task-map.ts";

/** The filter pill and the sheet it opens; counts come from every point of the day. */
export function MapFilterControl({
  model,
  allPoints,
}: {
  readonly model: TaskMapModel;
  readonly allPoints: readonly MapPoint[];
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <MapFilterButton
        filter={model.filter}
        count={model.points.length}
        onPress={() => {
          setOpen(true);
        }}
      />
      <MapFilterSheet
        isOpen={isOpen}
        points={allPoints}
        filter={model.filter}
        onFilter={model.onFilter}
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
}
