import { VisibilityPartOption } from "./VisibilityPartOption";
import type { PartCode } from "./visibility-parts";

interface Props {
  idPrefix: string;
  available: readonly PartCode[];
  always: readonly PartCode[];
  chosen: readonly PartCode[];
  onToggle: (part: PartCode, isOn: boolean) => void;
}

/** One row per part of the item, in the item's own order. */
export function VisibilityPartOptions({ idPrefix, available, always, chosen, onToggle }: Props) {
  return available.map((part) => (
    <VisibilityPartOption
      key={part}
      id={`${idPrefix}-${part}`}
      part={part}
      isAlways={always.includes(part)}
      isChecked={always.includes(part) || chosen.includes(part)}
      onToggle={(isOn) => {
        onToggle(part, isOn);
      }}
    />
  ));
}
