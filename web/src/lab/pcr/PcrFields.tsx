import type { ReactNode } from "react";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { Combobox } from "../../ui/Combobox";
import type { ComboboxOption } from "../../ui/Combobox";

interface LabeledSelectProps {
  label: string;
  value: string;
  options: readonly ComboboxOption[];
  onChange: (value: string) => void;
  placeholder?: string;
}

/** A label above one combobox picker (search inside the dropdown). */
export function LabeledSelect({
  label,
  value,
  options,
  onChange,
  placeholder,
}: LabeledSelectProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-label font-semibold text-ink">
        {label}
      </label>
      <Combobox
        id={id}
        value={value}
        options={options}
        onValueChange={onChange}
        placeholder={placeholder}
      />
    </div>
  );
}

/** A toggle card for one choice of a multi-choice question (filled when chosen, never outline-only). */
export function ChoiceCard(props: {
  checked: boolean;
  onToggle: () => void;
  title: string;
  icon: ReactNode;
}) {
  const { checked, onToggle, title, icon } = props;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className={cn(
        "flex h-12 min-w-40 flex-none items-center gap-3 rounded-xl border border-line bg-surface px-4 text-left text-label font-semibold whitespace-nowrap text-ink transition-colors hover:bg-surface-muted",
        checked && "border-action bg-action text-on-action hover:bg-action",
      )}
    >
      {icon}
      {title}
    </button>
  );
}
