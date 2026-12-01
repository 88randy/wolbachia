import { SelectMenu } from "../ui/SelectMenu";
import type { SelectMenuOption } from "../ui/SelectMenu";

interface W53ChoiceFieldProps {
  id: string;
  label: string;
  value: string;
  options: readonly SelectMenuOption[];
  onChange: (value: string) => void;
}

export function W53ChoiceField({ id, label, value, options, onChange }: W53ChoiceFieldProps) {
  return (
    <div className="flex min-w-44 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-ink-2">
        {label}
      </label>
      <SelectMenu
        id={id}
        ariaLabel={label}
        value={value}
        options={options}
        onValueChange={onChange}
      />
    </div>
  );
}
