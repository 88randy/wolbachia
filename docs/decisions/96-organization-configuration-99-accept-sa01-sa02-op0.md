---
id: 96
status: "Accepted (#99, client decisions supplied by owner); implementation assumptions explicit"
owner: "Client / owner"
---
Organization configuration (#99): accept SA01/SA02, OP01-OP04/OP17, MO02-MO04, WE15/WE18 and R02/R03. Explicit none/selected/all scopes intersect membership with one action-granting profile in both applicable dimensions; empty selected denies, new centers never widen it. Migrate legacy arrays atomically with consumers; quadrant UUIDs stay opaque until #108. Nine profiles are seeded once; government is portal.read only. Serialize privilege removal on the organization row, retain the last active administrator, compare revisions and append immutable authored configuration snapshots. Only the platform command creates organizations. Reuse #88's revisit/day/author/filter contract; retain #80/decision 91 over OP15 and existing OP16 dependent corrections. No new sync event/effect. [ASSUMPTION] With no verified sanitizer dependency, use strict bounded PNG validation/metadata stripping and an authorized same-origin media endpoint; ISO epi week is the editable initial default.
