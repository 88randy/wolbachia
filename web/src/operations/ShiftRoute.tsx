import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";
import { InlineNotice } from "../ui/InlineNotice";
import { TRACK_PERMISSION } from "./track/track-model";
import { ShiftTrackCard } from "./track/ShiftTrackCard";

/** The route of the shift (map + segments) when the user may read tracks; otherwise the reason. */
export function ShiftRoute({ shiftId }: { shiftId: string }) {
  const { t } = useTranslation();
  const canTrack = useCan()(TRACK_PERMISSION);
  if (canTrack) return <ShiftTrackCard shiftId={shiftId} />;
  return <InlineNotice tone="warning">{t("shift.gap.track")}</InlineNotice>;
}
