import { useCan } from "../../session/use-can";
import { VisibilityPanel } from "./VisibilityPanel";
import type { VisibilityKind } from "./visibility-parts";
import type { VisibilityScope } from "./visibility-query";

interface Props {
  scope: VisibilityScope;
  kind: VisibilityKind;
  itemId: string;
}

/**
 * "What the person sees" for a training or an evaluation rubric. Hidden, and never read, without
 * `training.manage` (the backend checks it again). Key it by item so another item restarts it.
 */
export function VisibilityControl({ scope, kind, itemId }: Props) {
  const can = useCan();
  if (!can("training.manage")) return null;
  return <VisibilityPanel scope={scope} kind={kind} itemId={itemId} />;
}
