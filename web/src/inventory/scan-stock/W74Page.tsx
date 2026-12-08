import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { useDocumentTitle } from "../../shell/use-document-title";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { CountActions } from "./CountActions";
import { CountResultSections } from "./CountResultSections";
import { CountScanned } from "./CountScanned";
import { LocationScan } from "./LocationScan";
import { UnitScan } from "./UnitScan";
import { useLocationCount } from "./use-location-count";
import type { LocationCount } from "./use-location-count";
import { useScanFocus } from "./use-scan-focus";

function ClosedCount({ model }: { model: LocationCount }) {
  const { t } = useTranslation();
  const { closed } = model;
  if (!closed) return null;
  const count = closed.difference_count ?? 0;
  return (
    <>
      <InlineNotice tone={count > 0 ? "warning" : "success"}>
        <p role="status">
          {count > 0 ? t("stockScan.count.closed", { count }) : t("stockScan.count.closedClean")}
        </p>
      </InlineNotice>
      <CountResultSections result={closed} />
      <div>
        <Button onClick={model.restart}>{t("stockScan.count.restart")}</Button>
      </div>
    </>
  );
}

function OpenCount({ model }: { model: LocationCount }) {
  const focus = useScanFocus(model.location);
  return (
    <>
      <LocationScan
        location={model.location}
        error={model.failure?.isLocation ? model.failure : undefined}
        inputRef={focus.locationInput}
        onScan={model.setLocation}
        onChange={model.changeLocation}
      />
      <UnitScan
        isLocked={model.location === undefined}
        inputRef={focus.unitInput}
        onScan={model.scanUnit}
      />
      {model.codes.length > 0 && <CountScanned model={model} />}
      {model.location !== undefined && <CountActions model={model} />}
      {model.preview && <CountResultSections result={model.preview} />}
    </>
  );
}

/** W74, count by location (#454): scan, compare with the expected stock, then close the count. */
export function W74Page() {
  const { t } = useTranslation();
  const model = useLocationCount();
  useDocumentTitle(t("stockScan.count.title"));
  return (
    <PageShell>
      <PageHeader
        title={t("stockScan.count.title")}
        description={t("stockScan.count.description")}
      />
      {model.closed ? <ClosedCount model={model} /> : <OpenCount model={model} />}
    </PageShell>
  );
}
