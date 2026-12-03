import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { useCan } from "../../session/use-can";
import { blockerKey } from "./closure-policy";
import type { Readiness } from "./closure-policy";
import { ResolveRemovalDialog } from "./ResolveRemovalDialog";

export type Blocker = Readiness["blockers"][number];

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

/** The blocker and, for an unconfirmed removal, its task as a muted second line. */
export function BlockerLabel({ blocker }: { blocker: Blocker }) {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const hasTask = blocker.reason === "removal_unconfirmed" && Boolean(blocker.target);
  return (
    <>
      <span className="font-medium">
        {t(blockerKey(blocker.reason), { reason: blocker.reason })}
      </span>
      {hasTask && (
        <span className="block text-caption text-ink-2">
          {blocker.task_due_date
            ? t("closure.blocker.taskPlanned", { date: formatDay(blocker.task_due_date) })
            : t("closure.blocker.taskNone")}
        </span>
      )}
    </>
  );
}

export function BlockerReference({ blocker }: { blocker: Blocker }) {
  const { t } = useTranslation();
  const { code, link } = blocker;
  if (!code) return <span aria-hidden="true">—</span>;
  const reference = t("closure.blocker.reference", { reference: code });
  // Only the incident cause has a record route; any other link is ignored, never misrouted.
  const isIncidentLink = Boolean(link) && blocker.reason === "incident_quadrant_closure";
  return (
    <span className="font-mono tabular-nums">
      {isIncidentLink ? (
        <Link to="/incidents/$code" params={{ code }}>
          {reference}
        </Link>
      ) : (
        reference
      )}
    </span>
  );
}

/** Where the blocker is resolved: its record, or the in-place resolution when allowed. */
export function BlockerActions(props: {
  blocker: Blocker;
  quadrantCode: string;
  refresh: () => void;
}) {
  const can = useCan();
  const { blocker } = props;
  const canResolve = blocker.reason === "removal_unrecovered" && can("removal.resolve");
  return (
    <span className="inline-flex items-center gap-3">
      <BlockerLink blocker={blocker} quadrantCode={props.quadrantCode} />
      {canResolve && blocker.id && (
        <ResolveRemovalDialog removalId={blocker.id} refresh={props.refresh} />
      )}
    </span>
  );
}
