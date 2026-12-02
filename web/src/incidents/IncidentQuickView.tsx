import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { FactList } from "../components/kit/FactList";
import type { Fact } from "../components/kit/FactList";
import { QuickView, QuickViewPanel } from "../components/kit/QuickView";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useFormatDateTime } from "../format/use-format-date-time";
import { buttonVariants } from "../ui/button-variants";
import { InlineNotice } from "../ui/InlineNotice";
import { Skeleton } from "../ui/Skeleton";
import { incidentOriginKey } from "./incident-labels";
import { IncidentDeadline } from "./IncidentDeadline";
import { incidentState } from "./incident-state";
import type { Incident } from "./incidents-query";

type Translate = (key: MessageKey) => string;

function whoAndWhat(incident: Incident, t: Translate): Fact[] {
  const unavailable = t("incidents.workspace.unavailable");
  return [
    {
      id: "type",
      label: t("incidents.workspace.type"),
      value: incident.type_snapshot?.label ?? unavailable,
    },
    {
      id: "severity",
      label: t("incidents.workspace.severity"),
      value: <StatusBadge domain="incidentSeverity" state={incident.severity} />,
    },
    {
      id: "owner",
      label: t("incidents.workspace.owner"),
      value: incident.owner_display ?? unavailable,
    },
    {
      id: "origin",
      label: t("incidents.workspace.origin"),
      value: t(incidentOriginKey(incident.origin)),
    },
  ];
}

function IncidentFacts({ incident }: { incident: Incident }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const when: Fact[] = [
    {
      id: "created",
      label: t("incidents.workspace.createdAt"),
      value: format(incident.created_at),
    },
    {
      id: "deadline",
      label: t("incidents.workspace.deadline"),
      value: <IncidentDeadline deadline={incident.deadline} />,
    },
  ];
  return <FactList facts={[...whoAndWhat(incident, t), ...when]} />;
}

function OpenRecord({ code }: { code: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/incidents/$code"
      params={{ code }}
      className={buttonVariants({ variant: "primary" })}
    >
      {t("kit.quickView.openRecord")}
    </Link>
  );
}

/** W6 quick view: the row's facts in a side panel; the full page stays one click away. */
export function IncidentQuickView({
  rows,
  isLoading,
}: {
  rows: readonly Incident[];
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  return (
    <QuickView kind={t("discovery.typeOne.incident")}>
      {(code) => (
        <IncidentPeek
          incident={rows.find((row) => row.code === code)}
          code={code}
          isLoading={isLoading}
        />
      )}
    </QuickView>
  );
}

function IncidentPeek({
  incident,
  code,
  isLoading,
}: {
  incident?: Incident;
  code: string;
  isLoading: boolean;
}) {
  return (
    <QuickViewPanel
      status={incident && <StatusBadge domain="incident" state={incidentState(incident)} />}
      actions={<OpenRecord code={code} />}
    >
      <PeekBody incident={incident} isLoading={isLoading} />
    </QuickViewPanel>
  );
}

function PeekBody({ incident, isLoading }: { incident?: Incident; isLoading: boolean }) {
  const { t } = useTranslation();
  if (incident) return <IncidentFacts incident={incident} />;
  if (isLoading)
    return (
      <div className="flex flex-col gap-3" role="status" aria-label={t("states.loading.label")}>
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} />
        ))}
      </div>
    );
  return <InlineNotice>{t("kit.quickView.notOnPage")}</InlineNotice>;
}
