import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Redo2, Undo2 } from "lucide-react";
import { AnnotationIconButton } from "../lab/AnnotationIconButton";
import { AnnotationToolPicker } from "../lab/AnnotationToolPicker";
import { AnnotationViewTools } from "../lab/AnnotationViewTools";
import { EggAnnotationCanvas } from "../lab/EggAnnotationCanvas";
import { useAnnotationViewerControls } from "../lab/use-annotation-viewer-controls";
import { useBlobUrl } from "../lab/use-blob-url";
import type { AnnotationMark } from "../lab/annotation-state";
import styles from "../lab/annotation.module.css";
import type { ContributionModel, ContributionPhoto } from "./use-contribution";

const DEFAULT_BOX = { width: 24, height: 24 };
type Controls = ReturnType<typeof useAnnotationViewerControls>;

function History({ model, isLocked }: { model: ContributionModel; isLocked: boolean }) {
  const { t } = useTranslation();
  const { marks, dispatch } = model;
  return (
    <>
      <AnnotationIconButton
        label={t("labAnnotation.editor.undo")}
        aria-disabled={marks.past.length === 0 || isLocked}
        onClick={() => {
          dispatch({ type: "undo" });
        }}
      >
        <Undo2 aria-hidden="true" />
      </AnnotationIconButton>
      <AnnotationIconButton
        label={t("labAnnotation.editor.redo")}
        aria-disabled={marks.future.length === 0 || isLocked}
        onClick={() => {
          dispatch({ type: "redo" });
        }}
      >
        <Redo2 aria-hidden="true" />
      </AnnotationIconButton>
    </>
  );
}

function Toolbar(props: { model: ContributionModel; controls: Controls; isLocked: boolean }) {
  const { model, controls, isLocked } = props;
  return (
    <div className={styles.toolbar}>
      <AnnotationToolPicker tool={model.tool} onToolChange={model.setTool} isLocked={isLocked} />
      <span className={styles.divider} role="separator" aria-orientation="vertical" />
      <History model={model} isLocked={isLocked} />
      <span className={styles.divider} role="separator" aria-orientation="vertical" />
      <AnnotationViewTools {...controls} />
    </div>
  );
}

function usePhotoImage(photo: ContributionPhoto) {
  const url = useBlobUrl(photo.file);
  return useMemo(
    () => (url ? { src: url, width: photo.width, height: photo.height } : undefined),
    [url, photo.width, photo.height],
  );
}

function editHandlers(model: ContributionModel, isLocked: boolean) {
  return {
    onMarksChange: isLocked
      ? undefined
      : (marks: AnnotationMark[]) => {
          model.dispatch({ type: "replace", marks });
        },
    onUndo: () => {
      model.dispatch({ type: "undo" });
    },
    onRedo: () => {
      model.dispatch({ type: "redo" });
    },
  };
}

/** The W35 canvas, tools and history on the contributor's own photo; nothing is forked. */
export function ContributeEditor(props: { model: ContributionModel; photo: ContributionPhoto }) {
  const { model } = props;
  const controls = useAnnotationViewerControls();
  const image = usePhotoImage(props.photo);
  const isLocked = model.phase !== "edit";
  const edit = editHandlers(model, isLocked);
  return (
    <div className={styles.viewer}>
      <Toolbar model={model} controls={controls} isLocked={isLocked} />
      {image && (
        <EggAnnotationCanvas
          ref={controls.canvas}
          image={image}
          marks={model.marks.marks}
          onMarksChange={edit.onMarksChange}

          tool={model.tool}
          onToolChange={model.setTool}
          defaultBox={DEFAULT_BOX}
          markerColor="var(--color-action)"
          showGrid={controls.showGrid}
          onZoomChange={controls.onZoomChange}
          onToggleGrid={controls.onGrid}
          onUndo={edit.onUndo}
          onRedo={edit.onRedo}
        />
      )}
    </div>
  );
}
