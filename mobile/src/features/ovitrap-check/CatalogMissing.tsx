import { CloudOff, RotateCw } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { DiscardCapture } from "./DiscardCaptureBanner.tsx";
import type { CaptureProps } from "./model.ts";

/** A draft without its downloaded options never shows an empty question: retry the download or discard. */
export function CatalogMissing(props: CaptureProps) {
  const { model, draft } = props;
  const t = useT();
  return (
    <ScreenScaffold header={<AppHeader title={t("field.capture.title")} />}>
      {model.errorKey ? <InfoNotice tone="danger" message={t(model.errorKey)} /> : null}
      <EmptyState
        icon={CloudOff}
        title={t("field.capture.catalogMissing")}
        message={t("field.capture.catalogMissingHint")}
        actionLabel={t("field.action.retry")}
        actionIcon={RotateCw}
        onAction={() => {
          void model.run(() => model.service.rehydrateSnapshots(draft.eventId), {
            eventId: draft.eventId,
          });
        }}
      />
      <DiscardCapture {...props} />
    </ScreenScaffold>
  );
}
