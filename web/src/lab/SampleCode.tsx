import type { SampleRow } from "./lab-lists";
import { SampleVoidDetails } from "./SampleVoidDetails";

export function SampleCode({ sample }: { sample: SampleRow }) {
  return (
    <span className="inline-flex min-w-0 flex-col gap-2">
      <span className={sample.voided ? "line-through" : undefined}>{sample.code}</span>
      {sample.voided && <SampleVoidDetails sample={sample} />}
    </span>
  );
}
