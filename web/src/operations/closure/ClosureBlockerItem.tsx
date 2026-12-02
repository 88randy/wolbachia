import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { useCan } from "../../session/use-can";
import { InlineNotice } from "../../ui/InlineNotice";
import { blockerKey } from "./closure-policy";
import type { Readiness } from "./closure-policy";
import { ResolveRemovalDialog } from "./ResolveRemovalDialog";

type Blocker = Readiness["blockers"][number];

/** The record behind a blocker: W30 review, W31 relocation or the point (the incident has its own link). */
function BlockerLink({ blocker, quadrantCode }: { blocker: Blocker; quadrantCode: string }) {
  const { t } = useTranslation();
  const target = blocker.target;
  if (target?.kind === "review_item")
    return (
      <Link to="/operations/reviews" search={{ peek: target.id }}>
        {t("closure.link.review")}
      </Link>
    );
  if (target?.kind === "relocation")
    return (
      <Link to="/operations/relocations" search={{ code: target.id }}>
        {t("closure.link.relocation")}
      </Link>
    );
  if (target?.kind === "point")
    return (
      <Link
        to="/quadrants/$code/points/$pointCode"
        params={{ code: quadrantCode, pointCode: target.code }}
      >
        {t("closure.link.point")}
      </Link>
    );
  return null;
}

function RemovalTask({ blocker }: { blocker: Blocker }) {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  if (blocker.reason !== "removal_unconfirmed" || !blocker.target) return null;
  return (
    <p>
      {blocker.task_due_date
        ? t("closure.blocker.taskPlanned", { date: formatDay(blocker.task_due_date) })
        : t("closure.blocker.taskNone")}
    </p>
  );
}

function BlockerReference({ blocker }: { blocker: Blocker }) {
  const { t } = useTranslation();
  const { code, link } = blocker;
  if (!code) return null;
  const reference = t("closure.blocker.reference", { reference: code });
  // Only the incident cause has a record route; any other link is ignored, never misrouted.
  const isIncidentLink = Boolean(link) && blocker.reason === "incident_quadrant_closure";
  return (
    <p className="font-mono tabular-nums">
      {isIncidentLink ? (
        <Link to="/incidents/$code" params={{ code }}>
          {reference}
        </Link>
      ) : (
        reference
      )}
    </p>
  );
}

export function ClosureBlockerItem(props: {
  blocker: Blocker;
  quadrantCode: string;
  refresh: () => void;
}) {
  const { t } = useTranslation();
  const can = useCan();
  const { blocker } = props;
  const canResolve = blocker.reason === "removal_unrecovered" && can("removal.resolve");
  return (
    <li>
      <InlineNotice tone="warning">
        <strong>{t(blockerKey(blocker.reason), { reason: blocker.reason })}</strong>
        <BlockerReference blocker={blocker} />
        <RemovalTask blocker={blocker} />
        <p>{t("closure.blocker.unblocker", { permission: blocker.permission })}</p>
        <BlockerLink blocker={blocker} quadrantCode={props.quadrantCode} />
        {canResolve && blocker.id && (
          <ResolveRemovalDialog removalId={blocker.id} refresh={props.refresh} />
        )}
      </InlineNotice>
    </li>
  );
}
