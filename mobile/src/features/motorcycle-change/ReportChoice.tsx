import { useT } from "../../i18n/I18nProvider.tsx";
import { ShiftAction } from "../shift-open/ShiftAction.tsx";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** Report the breakdown (default for this reason) or leave it for later; the change is saved either way. */
export function ReportChoice({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  const isReporting = model.draft?.reportIncident === true;
  return (
    <>
      <ShiftAction
        label={t("motoChange.action.reportIncident")}
        selected={isReporting}
        onPress={() => {
          model.edit({ reportIncident: true });
        }}
      />
      <ShiftAction
        label={t("motoChange.action.skipIncident")}
        selected={!isReporting}
        onPress={() => {
          model.edit({ reportIncident: false });
        }}
      />
    </>
  );
}
