import { Layers } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MAP_LAYER_LABELS } from "./use-map-display";
import type { LayerVisibility } from "./use-map-display";

interface Props {
  visible: LayerVisibility;
  onChange: (visible: LayerVisibility) => void;
}

/** Layer toggles behind one icon button floating in the map's top-right corner. */
export function LayerControls({ visible, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger
        aria-label={t("geography.map.layers")}
        className="absolute top-3 right-3 z-10 inline-flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-ink shadow-card hover:bg-surface-muted"
      >
        <Layers aria-hidden="true" className="size-5" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0 text-sm">
          <legend className="mb-2 font-semibold text-ink">{t("geography.map.layers")}</legend>
          {(Object.keys(MAP_LAYER_LABELS) as (keyof LayerVisibility)[]).map((kind) => (
            <label key={kind} className="inline-flex min-h-6 items-center gap-2">
              <input
                type="checkbox"
                checked={visible[kind]}
                onChange={(event) => {
                  onChange({ ...visible, [kind]: event.target.checked });
                }}
              />
              {t(MAP_LAYER_LABELS[kind])}
            </label>
          ))}
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}
