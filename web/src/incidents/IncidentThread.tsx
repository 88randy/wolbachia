import { incidentEventKey } from "./incident-labels";
import { incidentStateKey } from "./incident-state";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { Section } from "../components/kit/Section";
import { Timeline } from "../components/kit/Timeline";
import { useFormatDateTime } from "../format/use-format-date-time";
import { nameOrDash } from "../lookups/use-reference-names";

type IncidentEvent = Schemas["IncidentEvent"];

function EventDetail({ event }: { event: IncidentEvent }) {
  const { t } = useTranslation();
  return (
    <>
      {event.text && <p className="m-0 text-ink">{event.text}</p>}
      <p className="m-0">
        {event.author_display ?? t("incidents.workspace.system")} ·{" "}
        {t("incidents.workspace.eventStateNamed", {
          owner: nameOrDash(event.owner_display),
          severity: t(`incidents.severity.${event.severity}`),
          state: t(incidentStateKey(event.state)),
        })}
      </p>
    </>
  );
}

/** The complete immutable thread on the record rail, oldest first. */
export function IncidentThread({ events }: { events: readonly IncidentEvent[] }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const entries = events.map((event) => ({
    id: event.id,
    title: t(incidentEventKey(event.action)),
    dateTime: event.created_at,
    when: format(event.created_at),
    detail: <EventDetail event={event} />,
  }));
  return (
    <Section title={t("incidents.workspace.thread")}>
      {entries.length ? (
        <Timeline label={t("incidents.workspace.thread")} entries={entries} />
      ) : (
        <p className="m-0 text-label text-ink-2">{t("incidents.workspace.noEvents")}</p>
      )}
    </Section>
  );
}
