import { W53ChoiceField } from "../W53ChoiceField";
import type { useW54FilterFields } from "./use-w54-filter-fields";

export function W54FilterFields({
  fields,
}: {
  fields: ReturnType<typeof useW54FilterFields>["fields"];
}) {
  return (
    <div className="flex flex-wrap gap-4">
      {fields.map((field) => (
        <W53ChoiceField
          key={field.key}
          id={`w54-${field.key}`}
          label={field.label}
          value={field.value}
          options={field.options}
          onChange={field.onChange}
        />
      ))}
    </div>
  );
}
