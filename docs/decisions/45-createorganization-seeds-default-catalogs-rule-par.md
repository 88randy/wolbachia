---
id: 45
status: "Accepted (2026-11-03, #3); values pending client"
owner: "PYROBYTE / Client"
---
`create_organization` seeds default catalogs, rule parameters and permission codes. The permission seed records what it granted (`Profile.seeded_permission_codes`), never re-grants a revoked code and only touches profiles the seed created (`Profile.created_by_seed`); other profiles are skipped and reported. `manage.py seed_organization_defaults --organization <slug>` prints the plan and needs `--apply` to write. Parameters the brief gives no value for are seeded without a version (`value: null`) [PENDING client]; the launch list of catalogs and which are closed (`motorcycle-check-item`, `ovitrap-finding`) [PENDING #35]; seeded values must be validated with the program entomologist
