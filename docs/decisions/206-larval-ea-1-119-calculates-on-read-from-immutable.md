---
id: 206
status: "Accepted"
owner: "Orchestrator (client decisions delegated)"
---
Larval EA-1 (#119) calculates on read from immutable raw counts: `LarvalSurvey` rows never store derived values, so `CalculationResult` is a read-time projection `{metric, numerator, denominator, value, unit, protocol, reason, band}` pinned to the survey's named `protocol` (`op08-historical-v1`, code-owned, no formula editor). IPP, ICPP, ICP, IRP and Breteau use the OP08/planner formulas, one half-up rounding to one decimal, zero denominator `value:null, reason:zero_denominator`. [ASSUMPTION] OP08 adopts the historical manual (p.67 table 3), not the 2024 Annex 5; IPP and ICPP are adopted by default, ICP/IRP/Breteau (planner proposal) return `value:null, reason:protocol_not_verified` until the organization adopts them in `POST /larval-module/ {adopted_metrics}`. Species `aedes_aegypti`, `aedes_albopictus` are an [ASSUMPTION] pending the entomologist. Bands come only from #411 `BandVersion` (icp/irp/breteau) at the survey day's local closing instant; IPP/ICPP are never classified; none configured is `unconfigured`.
