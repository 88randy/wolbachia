import { PortalCutoff } from "./PortalCutoff";

/** The public page title block: data cutoff, large title and one lead line. */
export function PortalHero({
  cutoff,
  title,
  lead,
}: {
  cutoff: string | null;
  title: string;
  lead: string;
}) {
  return (
    <section className="flex flex-col gap-3">
      <PortalCutoff iso={cutoff} />
      <h1 className="m-0 text-3xl leading-tight font-bold tracking-tight text-navy">{title}</h1>
      <p className="m-0 max-w-2xl text-lg leading-7 text-ink-2">{lead}</p>
    </section>
  );
}
