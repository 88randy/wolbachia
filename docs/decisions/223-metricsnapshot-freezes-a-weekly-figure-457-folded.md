---
id: 223
status: "Accepted (#457)"
owner: "PYROBYTE"
---
MetricSnapshot freezes a weekly figure (#457, folded from #122): insert-only `analytics_metricsnapshot` keyed by organization, metric (`prevalence` or a larval metric), optional center/quadrant, epi year/week and `revision`. `POST /metric-snapshots/` (`analytics.snapshot.freeze`) calls the same selector as the live dashboard over the epi week, under the organization configuration try-lock (contention is a retryable 429), and appends revision + 1; `GET /metric-snapshots/` (`analytics.snapshot.read`) lists with server-side filters. Freezing also needs the source dashboard read grants over the exact area (the whole organization needs an all-scope grant). A later void never changes a stored row. The freeze holds the organization configuration lock while it aggregates, so other configuration edits of that organization answer 429 meanwhile; the list shows each metric only to readers of its own source dashboard over the row's area. [ASSUMPTION] Prevalence exposes no protocol identifier, so it stores its target policy version `OP10-v1`. Approved scientific fixtures still need the owner's source.
