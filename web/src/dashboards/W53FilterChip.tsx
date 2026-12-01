import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import type { SelectMenuOption } from "../ui/SelectMenu";

interface W53FilterChipProps {
  /** Translated name of what is filtered ("Centro"), so two chips are never ambiguous. */
  dimension?: string;
  value: string;
  options: readonly SelectMenuOption[];
  onRemove: () => void;
}

export function W53FilterChip({ dimension, value, options, onRemove }: W53FilterChipProps) {
  const { t } = useTranslation();
  if (!value) return null;
  const name =
    options.find((option) => option.value === value)?.label ?? t("analytics.w53.selectedScope");
  return (
    <Button size="sm" variant="tertiary" onClick={onRemove}>
      {t("analytics.filters.remove", { name: dimension ? `${dimension}: ${name}` : name })}
    </Button>
  );
}
