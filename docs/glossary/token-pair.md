---
table: "devices-and-sessions"
order: 70
term: "—"
code_name: "token pair"
api: "`TokenPair`, `accounts/token_pairs.py`"
---
Hashes of one access + refresh pair of a device session. A refresh consumes its pair and issues a child pair. Live families are kept in full for reuse detection. Ended families are pruned together by retention (#54); their device session audit row is kept.
