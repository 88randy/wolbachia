import { RotateCw, Wrench } from "lucide-react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import { ChoiceRow } from "../field-ui/ChoiceRow.tsx";
import { BREAKDOWN_REASON } from "./domain.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

function NoReasons({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  if (model.isDownloading) return <Skeleton />;
  return (
    <EmptyState
      icon={Wrench}
      title={t("motoChange.field.noReasons")}
      message={t("motoChange.field.downloadHint")}
      actionLabel={t("field.action.retry")}
      actionIcon={RotateCw}
      onAction={model.download}
    />
  );
}

/** The reasons of the downloaded catalog; a breakdown starts with its report chosen. */
export function ReasonOptions({ model }: { readonly model: ChangeModel }) {
  const locale = useLocale();
  const reasons = model.state?.catalog?.changeReasons ?? [];
  if (reasons.length === 0) return <NoReasons model={model} />;
  return reasons.map((reason) => (
    <ChoiceRow
      key={reason.code}
      icon={Wrench}
      label={locale === "en" && reason.label_en ? reason.label_en : reason.label_es}
      isSelected={reason.code === model.draft?.reasonCode}
      onPress={() => {
        model.edit({ reasonCode: reason.code, reportIncident: reason.code === BREAKDOWN_REASON });
      }}
    />
  ));
}
