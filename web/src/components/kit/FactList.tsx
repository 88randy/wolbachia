import type { ReactNode } from "react";

export interface Fact {
  id: string;
  label: ReactNode;
  value: ReactNode;
}

/** Label/value pairs in one column: the facts of a record in the right rail. */
export function FactList({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="m-0 flex flex-col divide-y divide-line">
      {facts.map((fact) => (
        <div
          key={fact.id}
          className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
        >
          <dt className="text-label text-ink-2">{fact.label}</dt>
          <dd className="m-0 text-right text-label font-medium text-ink tabular-nums [overflow-wrap:anywhere]">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
