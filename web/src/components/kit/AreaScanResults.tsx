import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { openRecord } from "../../discovery/record-links";
import type { RecordHit } from "../../scan/use-record-scan";

const LINK_CLASS =
  "flex min-h-8 items-center justify-between gap-3 rounded-md px-2 text-sm text-ink hover:bg-surface-muted hover:text-action";

interface AreaScanResultsProps {
  hits: readonly RecordHit[];
  /** The code was not found: offer the next step, a search over all records. */
  notFoundQuery: string | null;
  onOpened: () => void;
}

/** What scan mode shows under its field: at most five matching records, or the next step. */
export function AreaScanResults({ hits, notFoundQuery, onOpened }: AreaScanResultsProps) {
  const { t } = useTranslation();
  return (
    <>
      {notFoundQuery !== null && (
        <Link
          to="/search"
          search={{ q: notFoundQuery }}
          onClick={onOpened}
          className="text-sm font-semibold text-action hover:underline"
        >
          {t("discovery.search.paletteAll", { q: notFoundQuery })}
        </Link>
      )}
      {hits.length > 0 && (
        <ul className="m-0 flex list-none flex-col p-0">
          {hits.map((hit) => (
            <li key={`${hit.type}-${hit.id}`}>
              <Link {...openRecord(hit.type, hit.code)} onClick={onOpened} className={LINK_CLASS}>
                <span className="font-mono font-semibold">{hit.code}</span>
                <span className="text-xs text-ink-2">{t(`discovery.typeOne.${hit.type}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
