import { useTranslation } from "react-i18next";
import { Steps } from "./Steps";
import type { StepItem } from "./Steps";

/** The step header of a wizard on `FormLayout` (`steps` slot): "Paso 2 de 3" and the step row. */
export function FormSteps({ items, current }: { items: readonly StepItem[]; current: number }) {
  const { t } = useTranslation();
  const label = t("common.wizard.step", { current: current + 1, total: items.length });
  return (
    <div className="flex flex-col gap-2 border-b border-line px-6 py-4">
      <p className="m-0 font-mono text-caption text-ink-2 uppercase">{label}</p>
      <Steps label={label} items={items} current={current} />
    </div>
  );
}
