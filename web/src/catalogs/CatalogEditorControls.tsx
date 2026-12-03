import { CatalogAvailabilityNotice } from "./CatalogAvailabilityNotice";
import type { CatalogEditor } from "./use-catalog-editor";
import { CatalogEditorDialogs } from "./CatalogEditorDialogs";
import styles from "./catalogs.module.css";

/** Dialogs are scoped to one identity and slug; remounting aborts pending writes. */
export function CatalogEditorControls({
  editor,
  isReady,
}: {
  editor: CatalogEditor;
  isReady: boolean;
}) {
  return (
    <>
      <CatalogAvailabilityNotice editor={editor} isReady={isReady} />
      <p role="status" aria-live="polite" aria-atomic="true" className={styles.announcement}>
        {editor.announcement}
      </p>
      <CatalogEditorDialogs editor={editor} />
    </>
  );
}
