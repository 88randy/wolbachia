import type { ReactNode } from "react";
import { FactList } from "../components/kit/FactList";
import { EmptyValue } from "../ui/EmptyValue";

export interface LabFact {
  label: string;
  value: ReactNode;
}

/** The facts of a lab row in its quick view, on the kit `FactList` (one label/value column). */
export function LabFacts({ items }: { items: readonly LabFact[] }) {
  return (
    <FactList
      facts={items.map((item) => ({
        id: item.label,
        label: item.label,
        value: item.value ?? <EmptyValue />,
      }))}
    />
  );
}
