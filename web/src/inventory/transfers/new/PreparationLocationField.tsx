import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Combobox } from "../../../ui/Combobox";
import { ErrorState } from "../../../ui/ErrorState";
import { Skeleton } from "../../../ui/Skeleton";
import { useInventoryContext } from "../../use-inventory-context";
import { CHOICE_PAGE_SIZE, preparationLocationOptions } from "./preparation-query";
import { PreparationPager } from "./PreparationPager";
import { usePreparationFilter } from "./use-preparation-filter";
interface LocationFieldProps {
  id: string;
  label: string;
  value: string;
  counterpart: string;
  isDisabled: boolean;
  onChange: (value: string) => void;
}
function useLocationQuery(props: LocationFieldProps) {
  const scope = useInventoryContext();
  const controls = usePreparationFilter(props.counterpart);
  const query = useQuery(
    preparationLocationOptions(scope, {
      action: "create",
      ...(props.counterpart ? { counterpart: props.counterpart } : {}),
      ...controls.filter,
      page_size: CHOICE_PAGE_SIZE,
    }),
  );
  const options = (query.data?.results ?? []).map((row) => ({
    value: row.id,
    label: `${row.name} · ${row.code}`,
  }));
  const pager = {
    page: controls.filter.page,
    hasNext: Boolean(query.data?.next),
    isBusy: query.isFetching,
    onPage: controls.setPage,
  };
  return { query, options, pager, setSearch: controls.setSearch };
}
function useLocationPicker(props: LocationFieldProps) {
  const { t } = useTranslation();
  const result = useLocationQuery(props);
  const [selectedLabel, setLabel] = useState("");
  const picker = {
    id: props.id,
    value: props.value,
    options: result.options,
    selectedLabel,
    disabled: props.isDisabled,
    isLoading: result.query.isPending,
    emptyMessage: t("transfers.new.noLocations"),
    onSearch: result.setSearch,
    onValueChange: (value: string) => {
      setLabel(result.options.find((row) => row.value === value)?.label ?? "");
      props.onChange(value);
    },
  };
  return { ...result, picker };
}
/** Only the actual transfer action supplies this searchable, paginated location list. */
export function PreparationLocationField(props: LocationFieldProps) {
  const { query, pager, picker } = useLocationPicker(props);
  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-labelledby={`${props.id}-label`}>
      <label id={`${props.id}-label`} htmlFor={props.id} className="text-xs font-bold text-ink">
        {props.label}
      </label>
      <Combobox {...picker} />
      {query.isPending && <Skeleton />}
      {query.isError && (
        <ErrorState
          onRetry={() => {
            void query.refetch();
          }}
        />
      )}
      <PreparationPager {...pager} />
    </div>
  );
}
