import { Bike, RotateCw } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import { MotorcycleList } from "../shift-open/MotorcycleList.tsx";
import { MotorcycleScanner } from "../shift-open/MotorcycleScanner.tsx";
import type { ChangeModel } from "./use-motorcycle-change.ts";

function NoMotorcycles({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  if (model.isDownloading) return <Skeleton />;
  return (
    <EmptyState
      icon={Bike}
      title={t("motoChange.field.noMotorcycles")}
      message={t("motoChange.field.downloadHint")}
      actionLabel={t("field.action.retry")}
      actionIcon={RotateCw}
      onAction={model.download}
    />
  );
}

/** The downloaded fleet by list or QR; the motorcycle in use is shown but cannot be picked. */
export function MotorcyclePicker({ model }: { readonly model: ChangeModel }) {
  const options = model.state?.catalog?.motorcycles ?? [];
  const current = model.state?.current ?? "";
  if (options.length === 0) return <NoMotorcycles model={model} />;
  return (
    <>
      <MotorcycleScanner
        options={options}
        onFound={(option) => {
          if (!option.isBlocked && option.code !== current) model.edit({ toCode: option.code });
        }}
      />
      <MotorcycleList
        options={options}
        selectedCode={model.draft?.toCode ?? ""}
        currentCode={current}
        onSelect={(option) => {
          model.edit({ toCode: option.code });
        }}
      />
    </>
  );
}
