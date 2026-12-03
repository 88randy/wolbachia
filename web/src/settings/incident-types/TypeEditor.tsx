import { useOnlineStatus } from "../../shell/use-online-status";
import { useFormSheetDirty } from "../../components/kit/FormSheet";
import { useChangedFrom } from "../../forms/use-changed-from";
import { useTypeForm } from "./use-type-form";
import { TypeEditorForm } from "./TypeEditorForm";
import type { TypeEditorProps } from "./type-editor-props";
export function TypeEditor(props: TypeEditorProps) {
  const isOnline = useOnlineStatus();
  const controller = useTypeForm({
    scope: props.scope,
    item: props.item,
    review: props.onReview,
    onSaved: props.onSaved,
  });
  // The revision is adopted on save or review; only the typed fields count as unsaved input.
  const isChanged = useChangedFrom({ ...controller.draft, expected_revision: 0 });
  useFormSheetDirty(isChanged && !controller.isSaved);
  const isOwnerBlocked = !Object.values(controller.eligibility).every(Boolean);
  const canSave =
    props.isReady &&
    isOnline &&
    props.scope.identity.isSettled &&
    !isOwnerBlocked &&
    !controller.writer.needsReview;
  return (
    <TypeEditorForm
      {...props}
      controller={controller}
      canSave={canSave}
      isOwnerBlocked={isOwnerBlocked}
      isOnline={isOnline}
    />
  );
}
