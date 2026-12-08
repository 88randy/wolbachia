import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useDocumentTitle } from "../../shell/use-document-title";
import { LocationScan } from "./LocationScan";
import { PutawayResults } from "./PutawayResults";
import { UnitScan } from "./UnitScan";
import { usePutaway } from "./use-putaway";
import { useScanFocus } from "./use-scan-focus";

/** W73, scan put-away (#454): scan the location, then each unit; one result per unit. */
export function W73Page() {
  const { t } = useTranslation();
  const model = usePutaway();
  const focus = useScanFocus(model.location);
  useDocumentTitle(t("stockScan.putaway.title"));
  return (
    <PageShell>
      <PageHeader
        title={t("stockScan.putaway.title")}
        description={t("stockScan.putaway.description")}
      />
      <LocationScan
        location={model.location}
        error={model.locationError}
        inputRef={focus.locationInput}
        onScan={model.setLocation}
        onChange={model.changeLocation}
      />
      <UnitScan
        isLocked={model.location === undefined}
        inputRef={focus.unitInput}
        onScan={model.scanUnit}
      />
      <PutawayResults model={model} />
    </PageShell>
  );
}
