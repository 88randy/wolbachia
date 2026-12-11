import { DateField } from "../ui/DateField";
import type { InventoryTextProps } from "./InventoryTextField";

/** The date variant of an inventory field: optional dates can be cleared. */
export function InventoryDateField({
  field,
  label,
  error,
}: {
  field: InventoryTextProps;
  label: string;
  error: string | undefined;
}) {
  return (
    <DateField
      id={`inventory-${field.name}`}
      label={label}
      value={field.value}
      disabled={field.disabled}
      error={error}
      onChange={field.onChange}
      {...(field.required
        ? {}
        : {
            onClear: () => {
              field.onChange("");
            },
          })}
    />
  );
}
