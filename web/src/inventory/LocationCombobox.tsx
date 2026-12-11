import { useTranslation } from "react-i18next";
import { Combobox } from "../ui/Combobox";
import { LocationEmptyMessage } from "./LocationEmptyMessage";
import { useLocationDirectory } from "./use-location-directory";

/** Warehouses and storage points as options: the name, with the code as the muted detail. */
function useLocationOptions(excludeId: string | undefined) {
  const query = useLocationDirectory();
  const rows = query.data ?? [];
  const isRepeated = (name: string) => rows.filter((row) => row.name === name).length > 1;
  const options = rows
    .filter((location) => location.id !== excludeId)
    .map((location) => ({
      value: location.id,
      label: isRepeated(location.name) ? `${location.name} (${location.code})` : location.name,
      detail: location.code,
    }));
  return { options, isPending: query.isPending };
}

/** Pick a warehouse or storage point by name (its code is the muted detail); never an id. */
export function LocationCombobox(props: {
  id: string;
  label: string;
  value: string;
  excludeId?: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const { options, isPending } = useLocationOptions(props.excludeId);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={props.id} className="text-xs font-bold text-ink">
        {props.label}
      </label>
      <Combobox
        id={props.id}
        value={props.value}
        options={options}
        placeholder={t("inventory.option.choose")}
        isLoading={isPending}
        emptyMessage={<LocationEmptyMessage />}
        onValueChange={props.onChange}
      />
    </div>
  );
}
