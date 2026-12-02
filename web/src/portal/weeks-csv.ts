import type { WeekRow } from "./portal-data";

/** Byte order mark, so Excel reads the accents. */
const BOM = String.fromCharCode(0xfeff);

interface Headers {
  week: string;
  releases: string;
  quantity: string;
  suppressed: string;
  noData: string;
}

/** Withheld cells remain explicitly withheld in the downloaded table. */
export function weeksCsv(weeks: readonly WeekRow[], headers: Headers): string {
  const lines = [
    [headers.week, headers.releases, headers.quantity],
    ...weeks.map((week) => [
      week.weekStart,
      week.suppressed ? headers.suppressed : String(week.releases ?? headers.noData),
      week.suppressed ? headers.suppressed : String(week.quantity ?? headers.noData),
    ]),
  ].map((cells) => cells.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","));
  return `${BOM}${lines.join("\r\n")}`;
}

/** The numbers of the chart as a CSV (with BOM so Excel reads the accents). Aggregates only. */
export function downloadWeeksCsv(weeks: readonly WeekRow[], headers: Headers): void {
  const blob = new Blob([weeksCsv(weeks, headers)], { type: "text/csv;charset=utf-8" });
  const address = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = address;
  link.download = "releases-by-week.csv";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(address);
}
