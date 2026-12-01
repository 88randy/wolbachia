import { MapPointActions } from "./MapPointActions.tsx";
import { MapSheet } from "./MapSheet.tsx";
import { MapSheetControls } from "./MapSheetControls.tsx";
import { MapTaskSheetContent } from "./MapTaskSheetContent.tsx";
import type { MapDisplayProps } from "./map-display-types.ts";
import type { TaskMapModel } from "./use-task-map.ts";

interface Props {
  readonly model: TaskMapModel;
  readonly height: number;
  readonly onVisibleHeightChange: (height: number) => void;
  readonly onStart?: (id: string) => void;
  readonly showDirections: boolean;
  readonly locate?: MapDisplayProps["locate"];
  readonly emptyMessage?: string;
}

export function MapTaskPanel({ model, height, locate, ...props }: Props) {
  const footer = model.point ? (
    <MapPointActions
      point={model.point}
      showDirections={props.showDirections}
      onStart={props.onStart}
    />
  ) : undefined;
  const sheetProps = taskSheetProps({ model, height, ...props });
  return (
    <MapSheet
      {...sheetProps}
      footer={footer}
      controls={<MapSheetControls {...taskPanelControls(model, locate)} />}
    >
      <MapTaskSheetContent
        points={model.points}
        point={model.point}
        snap={model.sheet.snap}
        onSelect={model.select}
        onClose={model.close}
        onLegend={model.legend}
        emptyMessage={props.emptyMessage}
      />
    </MapSheet>
  );
}

function taskSheetProps({
  model,
  height,
  onVisibleHeightChange,
}: Pick<Props, "model" | "height" | "onVisibleHeightChange">) {
  return {
    availableHeight: height,
    snap: model.sheet.snap,
    onVisibleHeightChange,
    onSnapChange: (snap: typeof model.sheet.snap) => {
      model.dispatch({ type: "snap", snap });
    },
  };
}

function taskPanelControls(model: TaskMapModel, locate: MapDisplayProps["locate"]) {
  return {
    onLocate: locate?.onLocate,
    onLegend: model.legend,
    onNext: model.point ? model.selectNext : undefined,
  };
}
