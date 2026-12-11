---
id: 46
status: "Accepted (2026-11-03, #3)"
owner: "PYROBYTE"
---
Insert-only tables use `core.models.ImmutableMixin`: `save()` only inserts (or writes the void fields), bulk updates and upserts and the base manager are blocked, and a PostgreSQL trigger rejects raw `UPDATE` (except voiding from null) and `DELETE` on `rules_ruleparameterversion`
