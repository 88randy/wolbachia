import { useCallback } from "react";
import { MapPointActions } from "./MapPointActions.tsx";
import { MapSheet } from "./MapSheet.tsx";
import { MapSheetControls } from "./MapSheetControls.tsx";
import { MapTaskSheetContent } from "./MapTaskSheetContent.tsx";
import type { MapDisplayProps } from "./map-display-types.ts";
import type { TaskMapModel } from "./use-task-map.ts";
import type { CompactSheet, MapSheetSnap } from "./map-sheet-state.ts";

interface Props {
  readonly model: TaskMapModel;
  readonly height: number;
  readonly onVisibleHeightChange: (height: number) => void;
  readonly onStart?: (id: string) => void;
  readonly showDirections: boolean;
  readonly locate?: MapDisplayProps["locate"];
  readonly emptyMessage?: string;
  readonly isLoading?: boolean;
  /** Set by the full-screen map: one-row peek, and "next point" is always reachable. */
  readonly compact?: CompactSheet;
}

export function MapTaskPanel({ model, height, locate, compact, ...props }: Props) {
  const isPeekRow = compact !== undefined && model.sheet.snap === "peek";
  const footer =
    model.point && !isPeekRow ? (
      <MapPointActions
        point={model.point}
        showDirections={props.showDirections}
        onStart={props.onStart}
      />
    ) : undefined;
  const sheetProps = useTaskSheetProps({ model, height, ...props });
  return (
    <MapSheet
      {...sheetProps}
      compact={compact}
      footer={footer}
      controls={<MapSheetControls {...taskPanelControls(model, locate, compact !== undefined)} />}
    >
      <MapTaskSheetContent
        {...taskPanelContent(model, props)}
        isCompact={compact !== undefined}
        onStart={props.onStart}
      />
    </MapSheet>
  );
}

function taskPanelContent(model: TaskMapModel, props: Pick<Props, "emptyMessage" | "isLoading">) {
  return {
    points: model.points,
    point: model.point,
    snap: model.sheet.snap,
    onSelect: model.select,
    onClose: model.close,
    emptyMessage: props.emptyMessage,
    isLoading: props.isLoading,
    onClearFilter: () => {
      model.onFilter("all");
    },
  };
}

function useTaskSheetProps({
  model,
  height,
  onVisibleHeightChange,
}: Pick<Props, "model" | "height" | "onVisibleHeightChange">) {
  const { dispatch } = model;
  const onSnapChange = useCallback(
    (snap: MapSheetSnap) => {
      dispatch({ type: "snap", snap });
    },
    [dispatch],
  );
  return {
    availableHeight: height,
    snap: model.sheet.snap,
    onVisibleHeightChange,
    onSnapChange,
  };
}

function taskPanelControls(
  model: TaskMapModel,
  locate: MapDisplayProps["locate"],
  isCompact: boolean,
) {
  return {
    onLocate: locate?.onLocate,
    onLegend: model.legend,
    isLegendOpen: model.isLegendOpen,
    onNext: model.point || (isCompact && model.points.length > 0) ? model.selectNext : undefined,
  };
}
