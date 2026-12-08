import { parseQr } from "../ovitrap-check/domain.ts";
import type { SampleService } from "../samples/service.ts";
import type { ScannerInput } from "./domain.ts";
import type { ScannerDestination } from "./service.ts";

type Samples = Pick<SampleService, "admit" | "isBurned">;

/** A sample ID discarded on this phone never works again; otherwise the capture reader admits it. */
async function refusal(
  samples: Samples,
  id: string,
  isCurrent: () => boolean,
): Promise<"sampleBurned" | "unavailable" | null> {
  if (isCurrent() && (await samples.isBurned(id))) return "sampleBurned";
  if (!isCurrent() || !(await samples.admit(id, isCurrent)) || !isCurrent()) return "unavailable";
  return null;
}

/** A new sample QR supplies an identity; the capture reader owns admission. */
export async function sampleScannerRoute(
  input: ScannerInput,
  samples: Samples,
  isCurrent: () => boolean,
): Promise<ScannerDestination | null> {
  if (input.isManual) return null;
  const parsed = parseQr(input.value);
  if (parsed?.kind !== "sample") return null;
  if (input.expected && input.expected !== "sample") return { error: "kind" };
  const error = await refusal(samples, parsed.id, isCurrent);
  if (error !== null) return { error };
  return {
    route: {
      name: "sampleCapture",
      sampleId: parsed.id,
      sourceRef: null,
      manualCapture: false,
    },
  };
}
