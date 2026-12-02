import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import { Section } from "../components/kit/Section";
import { useFormatDateTime } from "../format/use-format-date-time";
import type { Incident } from "./incidents-query";
import { IncidentDeadline } from "./IncidentDeadline";
import { IncidentLinkedRecord } from "./IncidentLinkedRecord";

/** Rail facts of W7: owner, deadline, the linked record and when it was reported. */
export function IncidentSummary({ incident }: { incident: Incident }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const owner = incident.owner_display ?? t("incidents.workspace.unavailable");
  return (
    <Section title={t("kit.record.summary")}>
      <FactList
        facts={[
          { id: "owner", label: t("incidents.workspace.owner"), value: owner },
          {
            id: "deadline",
            label: t("incidents.workspace.deadline"),
            value: <IncidentDeadline deadline={incident.deadline} />,
          },
          {
            id: "linked",
            label: t("incidents.workspace.linked"),
            value: <IncidentLinkedRecord record={incident.linked_record} />,
          },
          {
            id: "created",
            label: t("incidents.workspace.createdAt"),
            value: format(incident.created_at),
          },
        ]}
      />
    </Section>
  );
}
