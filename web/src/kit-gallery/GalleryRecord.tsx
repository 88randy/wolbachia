import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import { Section } from "../components/kit/Section";
import { StatusBadge } from "../components/kit/StatusBadge";
import { Timeline } from "../components/kit/Timeline";

const OPENED = "2026-11-30T14:20:00Z";
const CLOSED = "2026-11-30T18:00:00Z";

function SampleTimeline() {
  const { t } = useTranslation();
  return (
    <Timeline
      label={t("shift.page.history")}
      entries={[
        { id: "a", title: t("shift.field.opened"), dateTime: OPENED, when: OPENED, tone: "info" },
        {
          id: "b",
          title: t("shift.field.closed"),
          dateTime: CLOSED,
          when: CLOSED,
          tone: "success",
        },
      ]}
    />
  );
}

/** The record template's pieces (rail facts and history) with sample values. */
export function GalleryRecord() {
  const { t } = useTranslation();
  return (
    <Section title={t("kit.gallery.layout")}>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <FactList
          facts={[
            { id: "courier", label: t("shift.field.courierShort"), value: "C. Canul" },
            { id: "moto", label: t("shift.field.motorcycle"), value: "M-DEMO-01" },
            {
              id: "state",
              label: t("shift.field.lifecycle"),
              value: <StatusBadge domain="shift" state="pending" />,
            },
          ]}
        />
        <SampleTimeline />
      </div>
    </Section>
  );
}
