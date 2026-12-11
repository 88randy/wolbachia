---
id: 217
status: "Accepted (#431)"
owner: "PYROBYTE"
---
Count correction (#431, LAB-02-G2): `egg_count.void` lets a user void and replace the counts or rejections they wrote; correcting somebody else's needs `egg_count.void_any` (supervisor and admin defaults), otherwise 403. The supervisor default also holds `egg_count.read` for the W35 history and the entomologist default holds `egg_count.void`.
