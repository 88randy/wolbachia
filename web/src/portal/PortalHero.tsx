import { PortalCutoff } from "./PortalCutoff";
import { PortalPeriodNote } from "./PortalPeriodNote";
import type { PortalPeriodData } from "./portal-data";

/** The public page title block: data cutoff and period, large title and one lead line. */
export function PortalHero({
  cutoff,
  period,
  title,
  lead,
}: {
  cutoff: string | null;
  period: PortalPeriodData;
  title: string;
  lead: string;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <PortalCutoff iso={cutoff} />
        <PortalPeriodNote period={period} />
      </div>
      <h1 className="m-0 text-3xl leading-tight font-bold tracking-tight text-ink">{title}</h1>
      <p className="m-0 max-w-2xl text-lg leading-7 text-ink-2">{lead}</p>
    </section>
  );
}
