---
id: 121
status: ""
owner: ""
---
W-03 organization, roles and scope (#147): `/settings/organization` and `/settings/roles` are organization-global, so routes, links and queries check only their action permission (`organization.read`, `role.read`), never a center grant (api-conventions: "Org-only configuration checks its action code"). The shell center selector is a filter only: persisted per user id + organization slug, cleared when invalid, never expands a grant, and a changed `/me/` permission/scope projection changes the session identity and drops cached results. Logo upload accepts PNG/JPEG/WebP normalized in the browser to bounded RGB/RGBA PNG (B-01 validator); SVG is rejected to preserve CSP. Country is read-only (update contract omits it). Row number taken as next free on master; renumber on merge.
