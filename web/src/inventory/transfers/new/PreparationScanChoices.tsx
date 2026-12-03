import type { TransferScan } from "./use-transfer-scan";
import { PreparationScanChoiceGroup } from "./PreparationScanChoiceGroup";

/** An ambiguous code never guesses: the person picks the exact lot or piece to add. */
export function PreparationScanChoices({ scan }: { scan: TransferScan }) {
  return (
    <>
      {scan.ambiguities.map((item) => (
        <PreparationScanChoiceGroup key={item.code} item={item} scan={scan} />
      ))}
    </>
  );
}
