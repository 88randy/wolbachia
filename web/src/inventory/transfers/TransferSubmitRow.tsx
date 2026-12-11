import { useId } from "react";
import { Cluster } from "../../components/kit/Cluster";
import { Button } from "../../ui/Button";

/** The last row of a signed step: what is still missing on the left, the action on the right. */
export function TransferSubmitRow(props: {
  /** What is still missing, already translated; null when nothing is. */
  reason: string | null;
  canSubmit: boolean;
  isBusy: boolean;
  label: string;
  onSubmit: () => void;
}) {
  const reasonId = useId();
  const isBlocked = props.reason !== null && !props.canSubmit;
  return (
    <Cluster justify="end">
      {isBlocked && (
        <p id={reasonId} className="m-0 mr-auto text-label text-ink-2">
          {props.reason}
        </p>
      )}
      <Button
        loading={props.isBusy}
        aria-disabled={!props.canSubmit || undefined}
        aria-describedby={isBlocked ? reasonId : undefined}
        onClick={() => {
          if (props.canSubmit) props.onSubmit();
        }}
      >
        {props.label}
      </Button>
    </Cluster>
  );
}
