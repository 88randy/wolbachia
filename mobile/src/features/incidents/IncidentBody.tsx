import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { IncidentCapture } from "./IncidentCapture.tsx";
import { IncidentDrafts } from "./IncidentDrafts.tsx";
import { unavailableKey } from "./domain.ts";
import type { IncidentKind } from "./types.ts";
import type { M12Model } from "./use-m-12.ts";

interface Props {
  readonly model: M12Model;
  readonly kind: IncidentKind;
}
export function IncidentBody({ model, kind }: Props) {
  const t = useT();
  const reason = model.state ? unavailableKey(model.state) : null;
  return (
    <>
      {reason ? <InfoNotice tone="warning" message={t(reason)} /> : null}
      <IncidentCapture model={model} kind={kind} />
      <IncidentDrafts model={model} kind={kind} />
    </>
  );
}
