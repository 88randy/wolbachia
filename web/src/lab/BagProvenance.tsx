import { StatusBadge } from "@/components/kit/StatusBadge";
import { BagTracePanel } from "./trace/BagTracePanel";
import type { Candidate } from "./lab-query";

/** The bag being counted, in large text, with its short origin card (never blocks the count). */
export function BagProvenance({ bag }: { bag: Candidate }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="m-0 text-3xl leading-9 font-bold tracking-tight text-ink">{bag.code}</h2>
        <StatusBadge domain="readingTiming" state={bag.is_lagged ? "lagged" : "on_time"} />
      </div>
      <BagTracePanel code={bag.code} variant="compact" />
    </div>
  );
}
