import { InventoryTextField } from "../InventoryTextField";
import type { InventoryFieldsProps } from "../inventory-form-types";
import { FieldGrid } from "../../components/kit/FieldGrid";
export function LotBiologicalFields(props: InventoryFieldsProps) {
  return (
    <FieldGrid>
      {[
        "species",
        "strain",
        "generation",
        "laid_on",
        "estimated_organism_count",
        "observations",
      ].map((name) => (
        <div key={name} className={name === "observations" ? "col-span-full" : undefined}>
          <InventoryTextField
            name={name}
            type={name === "laid_on" ? "date" : "text"}
            value={props.values[name] ?? ""}
            onChange={(value) => {
              props.setValue(name, value);
            }}
            disabled={props.disabled}
          />
        </div>
      ))}
    </FieldGrid>
  );
}
