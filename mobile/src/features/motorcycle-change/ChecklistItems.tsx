import { ListChecks, RotateCw } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import { SafetyItem } from "../shift-open/SafetyItem.tsx";
import type { Check } from "../shift-open/domain.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

function NoChecklist({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  if (model.isDownloading) return <Skeleton />;
  return (
    <EmptyState
      icon={ListChecks}
      title={t("field.open.noChecklist")}
      message={t("field.open.noChecklistHint")}
      actionLabel={t("field.action.retry")}
      actionIcon={RotateCw}
      onAction={model.download}
    />
  );
}

/** The downloaded safety items, answered for the new motorcycle exactly like `shift.open`. */
export function ChecklistItems({ model }: { readonly model: ChangeModel }) {
  const items = model.state?.catalog?.items ?? [];
  const checks = model.draft?.checks ?? [];
  if (items.length === 0) return <NoChecklist model={model} />;
  const change = (check: Check) => {
    model.edit({ checks: [...checks.filter((current) => current.item !== check.item), check] });
  };
  return items.map((item) => (
    <SafetyItem
      key={item.code}
      item={item}
      check={checks.find((check) => check.item === item.code)}
      onChange={change}
    />
  ));
}
