---
id: 216
status: "Accepted (#431)"
owner: "PYROBYTE"
---
Blind QA hides a count only from the user drawn for its recount (#431, amends row 157): a user holding an open recount assignment (a claim on a request nobody resolved or superseded) who did not author, complete or get disclosed it is blind to it; every other reader with the read grant sees it, so two non-drawn entomologists see the same W53 totals. Holding `recount.create` alone no longer hides anything. W35 lists and W53 carry `hidden_by_qa_count` (0 when nothing is hidden) so the screens can say how many counts quality control hides. [ASSUMPTION] The claim is the assignment: the model has no earlier per-person draw.
