/** The only supply unit the catalog has labels for today; others show as the catalog sends them. */
export function unitLabel(t: (key: "transfers.new.unit.piece") => string, unit: string): string {
  return unit === "piece" ? t("transfers.new.unit.piece") : unit;
}
