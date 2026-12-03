import type { Schemas } from "@wolbachia/api-client";
import { useCan } from "../../session/use-can";
import { useOnline } from "../../settings/organization/use-online";
import { ConditionCaptureForm } from "./ConditionCaptureForm";
import type { useConditionCapture } from "./use-condition-capture";
interface Props {
  capture: ReturnType<typeof useConditionCapture>;
  status: Schemas["ConditionStatus"];
  ready: boolean;
}
export function ConditionCapture(props: Props) {
  const can = useCan();
  const online = useOnline();
  if (!can("condition.create") || !props.status.can_create_condition) return null;
  return <ConditionCaptureForm {...props} online={online} />;
}
