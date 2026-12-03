import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { InfoHint } from "../../ui/InfoHint";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { Section } from "../../components/kit/Section";
import { useCouriers } from "../../scheduling/use-directories";
import { useDocumentTitle } from "../../shell/use-document-title";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { LiveMapCard } from "./LiveMapCard";
import { LiveShiftItem } from "./LiveShiftItem";
import { useLiveShifts } from "./use-live-shifts";
import { useLiveTracking } from "./use-live-tracking";

type Live = ReturnType<typeof useLiveShifts>;

function LiveBody({ live, courier }: { live: Live; courier: string | undefined }) {
  const { t } = useTranslation();
  if (live.isError) return <ErrorState onRetry={live.refetch} />;
  if (live.isPending) return <CardSkeleton />;
  if (live.shifts.length === 0) return <EmptyState kind="noData" message={t("live.empty")} />;
  return <LiveBoard live={live} courier={courier} />;
}

/**
 * W28, today's shifts (owner work-tool exception): a task layout on `PageShell` with the list and
 * the map in flush sections. A shift that closes disappears from the list and the map.
 */
export function W28Page() {
  const { t } = useTranslation();
  const search: Record<string, string | undefined> = useSearch({ strict: false });
  const live = useLiveShifts(search["courier"]);
  useDocumentTitle(t("live.title"));
  return (
    <PageShell>
      <PageHeader
        title={t("live.title")}
        description={
          <>
            {t("live.description", { count: live.shifts.length })}
            <InfoHint text={t("live.note")} />
          </>
        }
      />
      <LiveBody live={live} courier={search["courier"]} />
    </PageShell>
  );
}

function LiveBoard({ live, courier }: { live: Live; courier: string | undefined }) {
  const { t } = useTranslation();
  const { nameOf } = useCouriers(live.shifts.map((shift) => shift.courier));
  const tracking = useLiveTracking(live.shifts, courier);
  return (
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Section title={t("live.listTitle")} inset="flush">
        <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
          {live.shifts.map((shift) => (
            <LiveShiftItem
              key={shift.id}
              shift={shift}
              name={nameOf(shift.courier)}
              places={live.quadrantsOf(shift.courier).map((row) => row.code)}
              isChosen={courier === shift.courier}
              position={tracking.canTrack ? tracking.positionOf(shift.id) : null}
            />
          ))}
        </ul>
      </Section>
      <LiveMapCard
        quadrants={live.mapQuadrants}
        couriers={tracking.mapCouriers(nameOf)}
        track={tracking.track}
        staleAfterMinutes={tracking.staleAfterMinutes}
        errors={tracking.errors}
      />
    </div>
  );
}
