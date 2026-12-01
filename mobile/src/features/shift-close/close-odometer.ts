/** Warning, not a block: the closing reading is below where the motorcycle in use started this use. */
export function isBelowUseStart(odometer: string, startKm: number): boolean {
  return odometer !== "" && Number.isFinite(startKm) && Number(odometer) < startKm;
}
