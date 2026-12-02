# Shared analytics components

Presentational pieces that accept already authorized, display-ready data; they do not fetch,
filter or aggregate server records.

- `RelativeTime` takes an ISO `dateTime`, the organization's `timeZone`, and an optional
  deterministic `now` in milliseconds. It uses the UI language and the organization date
  formatter. The absolute time is available to screen readers and in a focus/hover tooltip.
- `TrendChart` takes `title`, period `labels`, and `series` (`id`, translated `label`, finite
  numeric `values`, optional palette `tone` 1–4). Each series supplies one value for every label
  and all series share a unit (`valueSuffix`). It draws thin Recharts lines (token color + dash
  pattern, legend, tooltip) and puts every raw value in the kit `ChartDataTable` under it.

Dashboard pages use the kit dashboard template instead (`docs/ui-kit/README.md`, template 5).
The former SVG chart stack, `KpiStrip`/`KpiCell` and `MiniBarChart` were removed in #453 (no
importers left).

Regression checks: `npx vitest run --maxWorkers=1 src/analytics` from `web/`.
