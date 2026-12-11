import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { Combobox } from "../../ui/Combobox";
import { InlineNotice } from "../../ui/InlineNotice";
import { ScanField } from "../../scan/ScanField";
import type { AssignmentDraft, ScanState } from "./use-assignment-draft";

const SCAN_KEYS: Record<Exclude<ScanState, "idle" | "loading">, MessageKey> = {
  notFound: "allocation.assignment.scanResultNotFound",
  duplicate: "allocation.assignment.scanResultDuplicate",
  failed: "allocation.assignment.scanResultFailed",
};

/** The lot that expires first comes first (FEFO), so the oldest stock leaves before the newest. */
function byExpiry(a: Schemas["Lot"], b: Schemas["Lot"]) {
  if (a.expiry_date === b.expiry_date) return a.code.localeCompare(b.code);
  if (!a.expiry_date) return 1;
  if (!b.expiry_date) return -1;
  return a.expiry_date.localeCompare(b.expiry_date);
}

function matches(lot: Schemas["Lot"], search: string) {
  const text = search.trim().toLowerCase();
  if (!text) return true;
  return `${lot.code} ${lot.supply_version.label}`.toLowerCase().includes(text);
}

type Lot = Schemas["Lot"];

function useLotOptions(lots: readonly Lot[], draft: AssignmentDraft, search: string) {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const added = new Set(draft.lines.map((line) => line.lotId));
  const exact = search.trim().toLowerCase();
  const isExact = (lot: Lot) => Number(lot.code.toLowerCase() === exact);
  const available = lots
    .filter(
      (lot) =>
        lot.status === "available" &&
        (lot.supply_version.identity_kind === "piece" || !added.has(lot.id)) &&
        matches(lot, search),
    )
    .sort(byExpiry)
    .sort((a, b) => isExact(b) - isExact(a));
  return available.map((lot, index) => ({
    value: lot.code,
    label: `${lot.supply_version.label} · ${lot.code}`,
    detail: [
      lot.expiry_date
        ? t("allocation.assignment.expires", { date: formatDay(lot.expiry_date) })
        : "",
      index === 0 && lot.expiry_date && !exact ? t("allocation.assignment.firstOut") : "",
    ]
      .filter(Boolean)
      .join(" · "),
  }));
}

function LotScan({ draft }: { draft: AssignmentDraft }) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  return (
    <ScanField
      id="allocation-lot-scan"
      expects="lot"
      label={t("allocation.assignment.scan")}
      value={code}
      onChange={setCode}
      onScan={(scanned) => {
        if (scanned === "") return;
        setCode("");
        void draft.addLot(scanned);
      }}
    />
  );
}

function ScanNotice({ scan }: { scan: ScanState }) {
  const { t } = useTranslation();
  return (
    <div aria-live="polite">
      {scan !== "idle" && scan !== "loading" && (
        <InlineNotice tone="warning">{t(SCAN_KEYS[scan])}</InlineNotice>
      )}
    </div>
  );
}

function LotPicker(props: { lots: readonly Lot[]; draft: AssignmentDraft }) {
  const { t } = useTranslation();
  const { draft } = props;
  const [search, setSearch] = useState("");
  const options = useLotOptions(props.lots, draft, search);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor="allocation-lot" className="text-xs font-bold text-ink">
        {t("allocation.assignment.lotAdder")}
      </label>
      <Combobox
        id="allocation-lot"
        value=""
        options={options}
        placeholder={t("allocation.assignment.lotAdderPlaceholder")}
        emptyMessage={t("allocation.assignment.noLots")}
        onSearch={setSearch}
        onValueChange={(code) => {
          setSearch("");
          void draft.addLot(code);
        }}
      />
      <ScanNotice scan={draft.scan} />
    </div>
  );
}

/**
 * ONE way to add a lot: pick it by name, or scan or type its code and press Enter (the exact code
 * comes first, so Enter adds it). Lots that expire first are listed first.
 */
export function LotAdder(props: { lots: readonly Lot[]; draft: AssignmentDraft }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <LotScan draft={props.draft} />
      <LotPicker {...props} />
    </div>
  );
}
