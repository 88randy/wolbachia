import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CONTROL_TRIGGER, FIELD_LABEL_CLASS, FIELD_STACK_CLASS } from "../ui/control-classes";

export interface PickerOption {
  value: string;
  /** What the user reads and searches: a name, never an id. */
  label: string;
  /** Second line, e.g. a role or a code. */
  hint?: string;
}

export interface OptionPickerProps {
  id: string;
  label: string;
  value: string;
  options: readonly PickerOption[];
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  invalid?: boolean;
  error?: string;
  /** Shown while the options load. */
  isLoading?: boolean;
}

function PickerTrigger(props: OptionPickerProps & { open: boolean; selected?: PickerOption }) {
  const { id, open, selected, placeholder, disabled, invalid, error } = props;
  return (
    <PopoverTrigger asChild>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-invalid={invalid || undefined}
        aria-describedby={error === undefined ? undefined : `${id}-error`}
        disabled={disabled}
        className={cn(
          CONTROL_TRIGGER,
          "justify-between",
          invalid && "border-critical-fg bg-critical-bg",
          selected === undefined ? "text-ink-3" : "text-ink",
        )}
      >
        <span className="min-w-0 truncate">{selected?.label ?? placeholder}</span>
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
      </button>
    </PopoverTrigger>
  );
}

function PickerItem(props: { option: PickerOption; isSelected: boolean; onPick: () => void }) {
  const { option, isSelected, onPick } = props;
  return (
    <CommandItem value={`${option.label} ${option.hint ?? ""}`} onSelect={onPick}>
      <Check
        aria-hidden="true"
        className={cn("size-4", isSelected ? "opacity-100" : "opacity-0")}
      />
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{option.label}</span>
        {option.hint !== undefined && (
          <span className="truncate text-xs text-ink-3">{option.hint}</span>
        )}
      </span>
    </CommandItem>
  );
}

function PickerList(props: OptionPickerProps & { onPicked: () => void }) {
  const { id, options, value, onChange, onPicked } = props;
  const { t } = useTranslation();
  return (
    <Command>
      <CommandInput placeholder={t("ui.picker.search")} />
      <CommandList id={`${id}-list`}>
        <CommandEmpty>
          {props.isLoading ? t("ui.picker.loading") : t("ui.picker.empty")}
        </CommandEmpty>
        {options.map((option) => (
          <PickerItem
            key={option.value}
            option={option}
            isSelected={option.value === value}
            onPick={() => {
              onChange(option.value);
              onPicked();
            }}
          />
        ))}
      </CommandList>
    </Command>
  );
}

/**
 * Searchable picker for people, courses, zones and similar records: type a few letters of the
 * name, pick with the keyboard or the pointer. It never asks for an id.
 */
export function OptionPicker(props: OptionPickerProps) {
  const { id, label, value, options, error } = props;
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <div className={FIELD_STACK_CLASS}>
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>
        {label}
      </label>
      <Popover open={open} onOpenChange={setOpen}>
        <PickerTrigger {...props} open={open} selected={selected} />
        <PopoverContent align="start" className="z-[90] w-[var(--radix-popover-trigger-width)] p-0">
          <PickerList
            {...props}
            onPicked={() => {
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {error !== undefined && (
        <p id={`${id}-error`} className="m-0 text-xs text-critical-fg">
          {error}
        </p>
      )}
    </div>
  );
}
