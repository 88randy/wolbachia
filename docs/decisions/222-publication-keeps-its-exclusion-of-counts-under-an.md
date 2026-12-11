---
id: 222
status: "Accepted (#431)"
owner: "PYROBYTE"
---
Publication keeps its exclusion of counts under an open recount (#431, clarifies row 216): the per-user rule of row 216 governs who sees a count in the lab screens (W35, W53, bag and history lists). Official exports (`lab_results`), the legacy comparison (W56) and the annotation export use `publishable_counts`: the same rule plus no count whose recount request is still unresolved and unsuperseded for a reader holding `recount.create` over its Bag, whether or not that reader holds a claim yet. The author and anyone already disclosed or having completed a recount keep the count. Readers without `recount.create` publish as before. A count owing no recount is exported to a `recount.create` holder (the #431 narrowing).
