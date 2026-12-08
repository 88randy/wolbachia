import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { Button } from "../../ui/Button";
import type { LocationCount } from "./use-location-count";

function ScannedChip({ code, model }: { code: string; model: LocationCount }) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center gap-1 rounded-lg border border-line bg-surface-muted py-1 pr-1 pl-3 font-mono text-label">
      {code}
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("stockScan.count.removeUnit", { code })}
        disabled={model.isBusy}
        onClick={() => {
          model.removeUnit(code);
        }}
      >
        <X aria-hidden="true" className="size-4" />
      </Button>
    </li>
  );
}

/** The units scanned so far. Removing one only edits this local list: nothing is recorded yet. */
export function CountScanned({ model }: { model: LocationCount }) {
  const { t } = useTranslation();
  const count = model.codes.length;
  return (
    <Section
      title={t("stockScan.count.scannedList")}
      description={t("stockScan.count.scanned", { count })}
    >
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {model.codes.map((code) => (
          <ScannedChip key={code} code={code} model={model} />
        ))}
      </ul>
    </Section>
  );
}
