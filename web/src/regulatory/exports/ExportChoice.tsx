import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface ExportChoiceProps<Value extends string> {
  legend: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
}

function ChoiceButton(props: { label: string; isSelected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={props.isSelected}
      onClick={props.onSelect}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-label font-semibold",
        props.isSelected
          ? "border-action bg-action text-on-action"
          : "border-line-strong bg-surface text-ink hover:border-ink-3",
      )}
    >
      {props.isSelected && <Check aria-hidden="true" className="size-4" />}
      {props.label}
    </button>
  );
}

/** A visible choice among few options: the selected one is filled and carries a check. */
export function ExportChoice<Value extends string>(props: ExportChoiceProps<Value>) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-label font-semibold text-ink-2">{props.legend}</legend>
      <div className="flex flex-wrap gap-2">
        {props.options.map((option) => (
          <ChoiceButton
            key={option.value}
            label={option.label}
            isSelected={option.value === props.value}
            onSelect={() => {
              props.onChange(option.value);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
