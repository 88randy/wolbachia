import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepHeaderProps {
  /** Accessible name of the list ("Pasos de la carga"). */
  label: string;
  /** Translated step names, in order. */
  steps: readonly string[];
  /** 1-based current step. */
  current: number;
}

function StepMark({
  number,
  isDone,
  isCurrent,
}: {
  number: number;
  isDone: boolean;
  isCurrent: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-6 flex-none place-items-center rounded-full font-mono text-caption font-semibold",
        isDone && "bg-success-fg text-on-action",
        isCurrent && "bg-action text-on-action",
        !isDone && !isCurrent && "bg-tint text-ink-2",
      )}
    >
      {isDone ? <Check className="size-3.5" strokeWidth={3} /> : number}
    </span>
  );
}

/**
 * The step header of a wizard (template: `FormLayout` + `StepHeader` in `notices` + Back/Next in
 * the `FormFooter`): every step by name, so the user sees where they are and what is left.
 */
export function StepHeader({ label, steps, current }: StepHeaderProps) {
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
      {steps.map((name, index) => {
        const number = index + 1;
        const isCurrent = number === current;
        return (
          <li
            key={name}
            aria-current={isCurrent ? "step" : undefined}
            className="flex min-w-0 flex-1 items-center gap-2"
          >
            <StepMark number={number} isDone={number < current} isCurrent={isCurrent} />
            <span
              className={cn(
                "min-w-0 text-label font-medium",
                isCurrent ? "text-ink" : "text-ink-2",
              )}
            >
              {name}
            </span>
            {number < steps.length && (
              <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-line-strong" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
