import type { SampleRow } from "../../lab/lab-lists";
import { SampleCode } from "../../lab/SampleCode";

export function W54SampleCode({ sample }: { sample: SampleRow }) {
  return <SampleCode sample={sample} />;
}
