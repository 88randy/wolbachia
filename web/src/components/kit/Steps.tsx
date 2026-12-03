import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface StepItem {
  id: string;
  title: ReactNode;
}

type StepState = "done" | "current" | "todo";

const STEP_CLASS: Record<StepState, { item: string; mark: string }> = {
  done: { item: "text-ink", mark: "bg-success-bg text-success-fg" },
  current: { item: "font-semibold text-ink", mark: "bg-action text-on-action" },
  todo: { item: "text-ink-2", mark: "bg-surface-muted text-ink-2" },
};

function stateOf(index: number, current: number): StepState {
  if (current >= 0 && index < current) return "done";
  return index === current ? "current" : "todo";
}

function Step({ item, index, state }: { item: StepItem; index: number; state: StepState }) {
  return (
    <li
      aria-current={state === "current" ? "step" : undefined}
      className={cn("flex min-w-0 items-center gap-2 text-label", STEP_CLASS[state].item)}
    >
      <span
        className={cn(
          "grid size-6 flex-none place-items-center rounded-full font-mono text-caption",
          STEP_CLASS[state].mark,
        )}
      >
        {state === "done" ? <Check aria-hidden="true" className="size-3.5" /> : index + 1}
      </span>
      {item.title}
    </li>
  );
}

/**
 * A row of numbered steps: done (check), current (filled, `aria-current="step"`) and to do. The
 * wizard header of `FormLayout` (`steps`) and the progress of a record that moves through a flow.
 * `current` is 0-based; -1 marks none (a voided record).
 */
export function Steps(props: { label: string; items: readonly StepItem[]; current: number }) {
  const { label, items, current } = props;
  return (
    <ol
      aria-label={label}
      className="m-0 flex list-none flex-wrap items-center gap-x-6 gap-y-3 p-0"
    >
      {items.map((item, index) => (
        <Step key={item.id} item={item} index={index} state={stateOf(index, current)} />
      ))}
    </ol>
  );
}
