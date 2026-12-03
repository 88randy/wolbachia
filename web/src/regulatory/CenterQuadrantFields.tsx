import { useQuery } from "@tanstack/react-query";
import { Combobox } from "./Combobox";
import { centersOptions, quadrantsOfCenterOptions } from "./reg-queries";
import type { RegScope } from "./reg-queries";

export interface CenterQuadrantLabels {
  center: string;
  centerPlaceholder: string;
  quadrant: string;
  /** Also the entry that clears the quadrant (every quadrant of the center). */
  quadrantPlaceholder: string;
}

interface CenterQuadrantFieldsProps {
  scope: RegScope;
  center: string;
  quadrant: string;
  labels: CenterQuadrantLabels;
  onChange: (next: { center?: string; quadrant: string }) => void;
}

function CenterPicker({ scope, center, labels, onChange }: CenterQuadrantFieldsProps) {
  const centers = useQuery(centersOptions(scope));
  return (
    <Combobox
      label={labels.center}
      value={center}
      placeholder={labels.centerPlaceholder}
      options={(centers.data?.results ?? []).map((row) => ({
        value: row.id,
        label: row.name,
        detail: row.code,
      }))}
      onChange={(next) => {
        onChange({ center: next, quadrant: "" });
      }}
    />
  );
}

function QuadrantPicker({ scope, center, quadrant, labels, onChange }: CenterQuadrantFieldsProps) {
  const quadrants = useQuery({
    ...quadrantsOfCenterOptions(scope, center),
    enabled: center !== "",
  });
  return (
    <Combobox
      label={labels.quadrant}
      value={quadrant}
      disabled={center === ""}
      placeholder={labels.quadrantPlaceholder}
      clearLabel={labels.quadrantPlaceholder}
      options={(quadrants.data?.results ?? []).map((row) => ({ value: row.id, label: row.code }))}
      onChange={(next) => {
        onChange({ quadrant: next });
      }}
    />
  );
}

/** The zone of an authorization: a center by name, then optionally one of its quadrants. */
export function CenterQuadrantFields(props: CenterQuadrantFieldsProps) {
  return (
    <>
      <CenterPicker {...props} />
      <QuadrantPicker {...props} />
    </>
  );
}
